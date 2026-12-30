"""Local, explicitly authorized ONVIF Media1/RTSP viewer. Python 3.10+."""
import argparse
import base64
import datetime as dt
import getpass
import hashlib
import ipaddress
import os
import re
import socket
import sys
import time
import uuid
import warnings
import xml.etree.ElementTree as ET
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlsplit, urlunsplit
from urllib.request import (HTTPDigestAuthHandler, HTTPPasswordMgrWithDefaultRealm,
                            HTTPRedirectHandler, ProxyHandler, Request, build_opener)

SOAP = "http://www.w3.org/2003/05/soap-envelope"
DEV = "http://www.onvif.org/ver10/device/wsdl"
MEDIA = "http://www.onvif.org/ver10/media/wsdl"
TT = "http://www.onvif.org/ver10/schema"
WSSE = "http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-secext-1.0.xsd"
WSU = "http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-utility-1.0.xsd"
DISC = "http://schemas.xmlsoap.org/ws/2005/04/discovery"
LIMIT = 1_048_576
PRIVATE = tuple(ipaddress.ip_network(s) for s in ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16"))

class CameraError(Exception):
    pass

def q(ns, tag):
    return f"{{{ns}}}{tag}"

def private_ip(host):
    try:
        ip = ipaddress.IPv4Address(host)
        return any(ip in network for network in PRIVATE)
    except (TypeError, ValueError):
        return False

def validated_url(value, schemes=("http", "https"), host=None):
    try:
        if not isinstance(value, str) or not value or any(ord(c) < 33 or ord(c) == 127 for c in value) or "\\" in value:
            raise ValueError
        u = urlsplit(value)
        if (u.scheme not in schemes or not private_ip(u.hostname) or
            (host is not None and u.hostname != host) or u.username is not None or
            u.password is not None or u.fragment or not u.path or
            (u.port is not None and not 1 <= u.port <= 65535)):
            raise ValueError
        if u.scheme != "rtsp" and u.query:
            raise ValueError
        return u
    except (TypeError, ValueError):
        raise CameraError("URL no válida: utiliza solo la IP privada y el servicio de tu cámara.") from None

def parse_xml(data):
    if len(data) > LIMIT or re.search(rb"<!\s*(?:DOCTYPE|ENTITY)", data, re.I):
        raise CameraError("XML no admitido.")
    try:
        # ONVIF SOAP is UTF-8. Reject alternate encodings to avoid DTD-filter bypass.
        return ET.fromstring(data.decode("utf-8"))
    except (ET.ParseError, UnicodeError):
        raise CameraError("Respuesta XML ONVIF inválida.") from None

def discovered_urls(data, peer):
    try:
        root = parse_xml(data)
        if root.tag != q(SOAP, "Envelope"):
            return []
        results = set()
        for match in root.findall(f".//{{{DISC}}}ProbeMatch"):
            for element in match.findall(q(DISC, "XAddrs")):
                for url in (element.text or "").split():
                    try:
                        validated_url(url, host=peer)
                        results.add(url)
                    except CameraError:
                        pass
        return sorted(results)
    except CameraError:
        return []

def discover(seconds=6, target=None):
    if target and not private_ip(target):
        raise CameraError("STEREN_CAMERA_IP debe contener una IPv4 privada.")
    probe = f'''<s:Envelope xmlns:s="{SOAP}" xmlns:a="http://schemas.xmlsoap.org/ws/2004/08/addressing" xmlns:d="{DISC}" xmlns:dn="http://www.onvif.org/ver10/network/wsdl">
    <s:Header><a:MessageID>urn:uuid:{uuid.uuid4()}</a:MessageID><a:To>urn:schemas-xmlsoap-org:ws:2005:04:discovery</a:To><a:Action>{DISC}/Probe</a:Action></s:Header>
    <s:Body><d:Probe><d:Types>dn:NetworkVideoTransmitter</d:Types></d:Probe></s:Body></s:Envelope>'''.encode()
    found = set()
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
        sock.setsockopt(socket.IPPROTO_IP, socket.IP_MULTICAST_TTL, 1)
        sock.bind(("", 0))
        deadline = time.monotonic() + seconds
        sock.sendto(probe, ("239.255.255.250", 3702))
        while time.monotonic() < deadline:
            sock.settimeout(max(0.05, deadline - time.monotonic()))
            try:
                data, peer = sock.recvfrom(65535)
            except socket.timeout:
                break
            if private_ip(peer[0]) and (not target or peer[0] == target):
                found.update(discovered_urls(data, peer[0]))
    return sorted(found)

def envelope(operation, username, password, now=None, nonce=None):
    root = ET.Element(q(SOAP, "Envelope"))
    if username is not None:
        nonce = os.urandom(20) if nonce is None else nonce
        created = (now or dt.datetime.now(dt.timezone.utc)).strftime("%Y-%m-%dT%H:%M:%SZ")
        digest = base64.b64encode(hashlib.sha1(nonce + created.encode() + password.encode()).digest()).decode()
        header = ET.SubElement(root, q(SOAP, "Header"))
        security = ET.SubElement(header, q(WSSE, "Security"), {q(SOAP, "mustUnderstand"): "1"})
        token = ET.SubElement(security, q(WSSE, "UsernameToken"))
        ET.SubElement(token, q(WSSE, "Username")).text = username
        ET.SubElement(token, q(WSSE, "Password"), {"Type": "http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-username-token-profile-1.0#PasswordDigest"}).text = digest
        ET.SubElement(token, q(WSSE, "Nonce"), {"EncodingType": "http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-soap-message-security-1.0#Base64Binary"}).text = base64.b64encode(nonce).decode()
        ET.SubElement(token, q(WSU, "Created")).text = created
    ET.SubElement(root, q(SOAP, "Body")).append(operation)
    return ET.tostring(root, encoding="utf-8", xml_declaration=True)

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None

def response_body(data):
    root = parse_xml(data)
    if root.tag != q(SOAP, "Envelope"):
        raise CameraError("El servicio no devolvió SOAP 1.2.")
    body = root.find(q(SOAP, "Body"))
    if body is None:
        raise CameraError("SOAP sin cuerpo.")
    fault = body.find(q(SOAP, "Fault"))
    if fault is not None:
        content = " ".join(fault.itertext()).lower()
        if any(s in content for s in ("notauthorized", "failedauthentication", "unauthorized")):
            raise CameraError("ONVIF rechazó la autorización. Comprueba usuario, clave, ONVIF y hora de la cámara.")
        raise CameraError("La cámara rechazó la operación SOAP solicitada.")
    return body

class Client:
    def __init__(self, device_url, username, password):
        self.host = validated_url(device_url).hostname
        self.device_url = device_url
        self.username = username
        self.password = password

    def call(self, url, ns, name, operation=None):
        validated_url(url, host=self.host)
        op = operation if operation is not None else ET.Element(q(ns, name))
        data = envelope(op, self.username, self.password)
        manager = HTTPPasswordMgrWithDefaultRealm()
        manager.add_password(None, url, self.username, self.password)
        opener = build_opener(ProxyHandler({}), NoRedirect(), HTTPDigestAuthHandler(manager))
        request = Request(url, data=data, method="POST", headers={
            "Content-Type": f'application/soap+xml; charset=utf-8; action="{ns}/{name}"',
            "Accept": "application/soap+xml, text/xml"
        })
        try:
            with opener.open(request, timeout=8) as res:
                result = response_body(res.read(LIMIT + 1))
        except HTTPError as exc:
            if exc.code in (401, 403):
                raise CameraError("ONVIF rechazó usuario o clave. Comprueba la configuración oficial.") from None
            if exc.code >= 500:
                # SOAP faults may be delivered with HTTP 500.
                response_body(exc.read(LIMIT + 1))
            raise CameraError(f"Servicio ONVIF respondió HTTP {exc.code}.") from None
        except (URLError, OSError, ValueError):
            raise CameraError("No se pudo conectar al servicio ONVIF. Comprueba red, puerto y hora.") from None
        if result.find(q(ns, name + "Response")) is None:
            raise CameraError("La respuesta no coincide con la operación ONVIF solicitada.")
        return result

    def media_url(self):
        op = ET.Element(q(DEV, "GetCapabilities"))
        ET.SubElement(op, q(DEV, "Category")).text = "Media"
        body = self.call(self.device_url, DEV, "GetCapabilities", op)
        value = body.findtext(f".//{{{TT}}}Media/{{{TT}}}XAddr")
        if not value:
            raise CameraError("No se anunció Media1. Usa --media-url con el endpoint previamente confirmado.")
        validated_url(value.strip(), host=self.host)
        return value.strip()

    def profiles(self, media_url):
        body = self.call(media_url, MEDIA, "GetProfiles")
        profiles = []
        for item in body.findall(f".//{{{MEDIA}}}Profiles"):
            token = item.get("token")
            if token and len(token) <= 512:
                width = item.findtext(f".//{{{TT}}}Resolution/{{{TT}}}Width", "")
                height = item.findtext(f".//{{{TT}}}Resolution/{{{TT}}}Height", "")
                label = f"{width}x{height}" if width.isdigit() and height.isdigit() else "Resolución no anunciada"
                profiles.append((token, label))
        if not profiles:
            raise CameraError("No se encontraron perfiles de video Media1.")
        return profiles

    def stream_uri(self, media_url, token):
        op = ET.Element(q(MEDIA, "GetStreamUri"))
        setup = ET.SubElement(op, q(MEDIA, "StreamSetup"))
        ET.SubElement(setup, q(TT, "Stream")).text = "RTP-Unicast"
        ET.SubElement(ET.SubElement(setup, q(TT, "Transport")), q(TT, "Protocol")).text = "RTSP"
        ET.SubElement(op, q(MEDIA, "ProfileToken")).text = token
        body = self.call(media_url, MEDIA, "GetStreamUri", op)
        value = body.findtext(f".//{{{MEDIA}}}MediaUri/{{{TT}}}Uri")
        if not value:
            raise CameraError("La cámara no anunció una URI de video.")
        value = value.strip()
        validated_url(value, ("rtsp",), self.host)
        return value

def authenticated_stream(uri, host, username, password):
    u = validated_url(uri, ("rtsp",), host)
    auth = quote(username, safe="") + ":" + quote(password, safe="")
    return urlunsplit((u.scheme, auth + "@" + u.netloc, u.path, u.query, ""))

def choose(items, prompt):
    for i, item in enumerate(items, 1):
        print(f"  {i}. {item}")
    value = input(prompt).strip()
    if not value.isascii() or not value.isdecimal() or not 1 <= int(value) <= len(items):
        raise CameraError("Selección inválida; vuelve a ejecutar el programa.")
    return int(value) - 1

def show_video(uri, cv=None):
    # Keep credentials in this process, not in command-line arguments or files.
    os.environ["OPENCV_LOG_LEVEL"] = "OFF"
    os.environ["OPENCV_FFMPEG_LOGLEVEL"] = "-8"
    os.environ["OPENCV_FFMPEG_CAPTURE_OPTIONS"] = "rtsp_transport;tcp"
    os.environ.pop("OPENCV_FFMPEG_DEBUG", None)
    if cv is None:
        try:
            import cv2 as cv
        except ImportError:
            raise CameraError("Instala OpenCV: python -m pip install -r requirements-direct.txt") from None
    params = [cv.CAP_PROP_OPEN_TIMEOUT_MSEC, 8000, cv.CAP_PROP_READ_TIMEOUT_MSEC, 5000]
    title = "BlackMamba Sentinel - CCTV directo"
    cap = None
    shown = False
    try:
        cap = cv.VideoCapture(uri, cv.CAP_FFMPEG, params)
        if not cap.isOpened():
            raise CameraError("RTSP no abrió. ONVIF puede funcionar aunque RTSP requiera otra autorización.")
        while True:
            ok, frame = cap.read()
            if not ok:
                raise CameraError("El video no entregó un fotograma o se desconectó. Reintenta.")
            cv.imshow(title, frame)
            if not shown:
                print("Video directo: primer fotograma recibido. Q o Esc para cerrar.")
                shown = True
            key = cv.waitKey(1) & 0xff
            if key in (ord("q"), ord("Q"), 27) or cv.getWindowProperty(title, cv.WND_PROP_VISIBLE) < 1:
                break
    except cv.error:
        raise CameraError("OpenCV no pudo abrir o mostrar el video.") from None
    finally:
        if cap is not None:
            cap.release()
        if shown:
            cv.destroyAllWindows()

def main():
    parser = argparse.ArgumentParser(description="CCTV autorizada por ONVIF/RTSP, sin teléfono conectado.")
    parser.add_argument("--device", help="URL ONVIF Device previamente confirmada")
    parser.add_argument("--media-url", help="URL Media1 confirmada, de la misma IP")
    parser.add_argument("--check", action="store_true", help="Verifica ONVIF, sin abrir video")
    args = parser.parse_args()
    if args.media_url and not args.device:
        raise CameraError("--media-url requiere --device.")
    if not sys.stdin.isatty():
        raise CameraError("Ejecuta este programa en una terminal interactiva.")
    device = args.device
    target = os.getenv("STEREN_CAMERA_IP")
    if not device:
        print("Buscando anuncios ONVIF en la red local (6 s)...")
        endpoints = discover(target=target)
        if endpoints:
            print("Elige exclusivamente tu cámara (la IP se puede consultar en el router).")
            device = endpoints[choose(endpoints, "Número de servicio: ")]
        else:
            device = input("No hubo anuncios. URL ONVIF obtenida del router/doctor (vacío para salir): ").strip()
            if not device:
                return 1
    host = validated_url(device).hostname
    if args.media_url:
        validated_url(args.media_url, host=host)
    print("Se realizará una conexión privada a la IP:", host)
    if input("¿Es tu cámara autorizada? [s/N]: ").strip().lower() != "s":
        return 1
    username = input("Usuario ONVIF configurado (ej. admin): ").strip()
    if not username:
        raise CameraError("Indica el usuario ONVIF autorizado.")
    with warnings.catch_warnings():
        warnings.simplefilter("error", getpass.GetPassWarning)
        try:
            password = getpass.getpass("Contraseña ONVIF (oculta): ")
        except getpass.GetPassWarning:
            raise CameraError("No se pudo garantizar la entrada oculta de la contraseña.") from None
    if not password:
        raise CameraError("No se admite una contraseña vacía.")
    client = Client(device, username, password)
    media = args.media_url or client.media_url()
    print("Servicio Media1 localizado.")
    profiles = client.profiles(media)
    i = choose([label for token, label in profiles], "Perfil de video: ") if len(profiles) > 1 else 0
    stream = client.stream_uri(media, profiles[i][0])
    print("ONVIF autenticado y URI RTSP recibida. Esto aún no confirma decodificación de video.")
    if not args.check:
        show_video(authenticated_stream(stream, host, username, password))
    return 0

if __name__ == "__main__":
    try:
        sys.exit(main())
    except (CameraError, KeyboardInterrupt, EOFError, OSError) as exc:
        print(str(exc) if isinstance(exc, CameraError) else "Sesión detenida o error de red local.", file=sys.stderr)
        sys.exit(1)
