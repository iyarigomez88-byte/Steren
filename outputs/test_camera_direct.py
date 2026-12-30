import base64
import datetime as dt
import hashlib
import io
import unittest
from unittest.mock import MagicMock, patch
import xml.etree.ElementTree as ET
from urllib.error import HTTPError

import camera_direct as c

DEVICE = "http://192.168.1.8:8000/onvif/device_service"
MEDIA_URL = "http://192.168.1.8:8000/onvif/media_service"
URI = "rtsp://192.168.1.8:554/stream?channel=1"

def soap(inner):
    return f'<s:Envelope xmlns:s="{c.SOAP}" xmlns:d="{c.DEV}" xmlns:m="{c.MEDIA}" xmlns:t="{c.TT}"><s:Body>{inner}</s:Body></s:Envelope>'.encode()

class DirectTest(unittest.TestCase):
    def test_private_ranges(self):
        for host in ("10.0.1.3", "172.16.1.2", "192.168.1.8"):
            self.assertTrue(c.private_ip(host))
        for host in ("127.0.0.1", "169.254.1.1", "172.32.1.1", "8.8.8.8", "localhost", None):
            self.assertFalse(c.private_ip(host))

    def test_url_validation(self):
        self.assertEqual(c.validated_url(DEVICE).hostname, "192.168.1.8")
        for url in ("http://192.168.1.8:0/service", "http://user:pass@192.168.1.8/service",
                    "http://192.168.1.8/service#frag", "https://example.org/service",
                    "http://192.168.1.8/service?x=1", "http://192.168.1.8\\other/service",
                    "http://192.168.1.8/\tservice"):
            with self.subTest(url=url), self.assertRaises(c.CameraError):
                c.validated_url(url)

    def test_same_device_service(self):
        with self.assertRaises(c.CameraError):
            c.validated_url("http://192.168.1.9/media", host="192.168.1.8")

    def test_xml_limits_and_entities(self):
        for data in (b"<!DOCTYPE a><a/>", b"<!ENTITY a 'foo'><a/>", b"<a>", b"x" * (c.LIMIT + 1)):
            with self.assertRaises(c.CameraError):
                c.parse_xml(data)

    def test_discovery_checks_sender(self):
        data = f'<s:Envelope xmlns:s="{c.SOAP}" xmlns:d="{c.DISC}"><s:Body><d:ProbeMatches><d:ProbeMatch><d:XAddrs>{DEVICE} http://192.168.1.9/onvif https://evil.example/service</d:XAddrs></d:ProbeMatch></d:ProbeMatches></s:Body></s:Envelope>'.encode()
        self.assertEqual(c.discovered_urls(data, "192.168.1.8"), [DEVICE])
        self.assertEqual(c.discovered_urls(data, "192.168.1.9"), ["http://192.168.1.9/onvif"])
        self.assertEqual(c.discovered_urls(data, "8.8.8.8"), [])
        self.assertEqual(c.discovered_urls(b"bad xml", "192.168.1.8"), [])

    def test_username_token_digest(self):
        now = dt.datetime(2026, 1, 2, 3, 4, 5, tzinfo=dt.timezone.utc)
        nonce = b"0123456789"
        root = ET.fromstring(c.envelope(ET.Element(c.q(c.DEV, "GetCapabilities")), "a&b", "secret", now, nonce))
        expected = base64.b64encode(hashlib.sha1(nonce + b"2026-01-02T03:04:05Zsecret").digest()).decode()
        self.assertEqual(root.findtext(f".//{{{c.WSSE}}}Password"), expected)
        self.assertEqual(root.findtext(f".//{{{c.WSSE}}}Username"), "a&b")
        self.assertNotIn(b"secret", ET.tostring(root))

    def test_auth_fault_is_sanitized(self):
        xml = soap("<s:Fault><s:Reason><s:Text>NotAuthorized secret</s:Text></s:Reason></s:Fault>")
        with self.assertRaises(c.CameraError) as cm:
            c.response_body(xml)
        self.assertIn("autorización", str(cm.exception))
        self.assertNotIn("secret", str(cm.exception))

    def test_redirects_denied(self):
        self.assertIsNone(c.NoRedirect().redirect_request(None, None, 302, "Found", {}, "https://example.org"))

    @patch.object(c, "build_opener")
    def test_call_prepares_auth_and_disables_proxy(self, build):
        opener = build.return_value
        res = opener.open.return_value.__enter__.return_value
        res.read.return_value = soap("<d:GetCapabilitiesResponse/>")
        c.Client(DEVICE, "admin", "secret").call(DEVICE, c.DEV, "GetCapabilities")
        req = opener.open.call_args.args[0]
        self.assertEqual(req.full_url, DEVICE)
        self.assertNotIn(b"secret", req.data)
        self.assertEqual(build.call_args.args[0].proxies, {})
        self.assertIsInstance(build.call_args.args[1], c.NoRedirect)
        self.assertIsInstance(build.call_args.args[2], c.HTTPDigestAuthHandler)

    @patch.object(c, "build_opener")
    def test_http_denied_message(self, build):
        build.return_value.open.side_effect = HTTPError(DEVICE, 401, "secret", {}, io.BytesIO(b""))
        with self.assertRaises(c.CameraError) as cm:
            c.Client(DEVICE, "admin", "secret").call(DEVICE, c.DEV, "GetCapabilities")
        self.assertNotIn("secret", str(cm.exception))

    @patch.object(c, "build_opener")
    def test_wrong_response_rejected(self, build):
        build.return_value.open.return_value.__enter__.return_value.read.return_value = soap("<d:OtherResponse/>")
        with self.assertRaises(c.CameraError):
            c.Client(DEVICE, "admin", "secret").call(DEVICE, c.DEV, "GetCapabilities")

    def test_complete_mock_media_negotiation(self):
        client = c.Client(DEVICE, "admin", "secret")
        client.call = MagicMock(side_effect=[
            c.response_body(soap(f"<d:GetCapabilitiesResponse><d:Capabilities><t:Media><t:XAddr>{MEDIA_URL}</t:XAddr></t:Media></d:Capabilities></d:GetCapabilitiesResponse>")),
            c.response_body(soap('<m:GetProfilesResponse><m:Profiles token="p&amp;1"><t:VideoEncoderConfiguration><t:Resolution><t:Width>1920</t:Width><t:Height>1080</t:Height></t:Resolution></t:VideoEncoderConfiguration></m:Profiles></m:GetProfilesResponse>')),
            c.response_body(soap(f"<m:GetStreamUriResponse><m:MediaUri><t:Uri>{URI}</t:Uri></m:MediaUri></m:GetStreamUriResponse>"))
        ])
        media = client.media_url()
        self.assertEqual(media, MEDIA_URL)
        self.assertEqual(client.profiles(media), [("p&1", "1920x1080")])
        self.assertEqual(client.stream_uri(media, "p&1"), URI)
        op = client.call.call_args.args[3]
        self.assertEqual(op.findtext(c.q(c.MEDIA, "ProfileToken")), "p&1")
        self.assertEqual(op.findtext(f".//{{{c.TT}}}Protocol"), "RTSP")

    def test_cross_host_stream_rejected(self):
        client = c.Client(DEVICE, "admin", "secret")
        client.call = MagicMock(return_value=c.response_body(soap("<m:GetStreamUriResponse><m:MediaUri><t:Uri>rtsp://192.168.1.9:554/stream</t:Uri></m:MediaUri></m:GetStreamUriResponse>")))
        with self.assertRaises(c.CameraError):
            client.stream_uri(MEDIA_URL, "profile")

    def test_credentials_encoding_in_process(self):
        uri = c.authenticated_stream(URI, "192.168.1.8", "a@b", "p:/#&")
        self.assertEqual(uri, "rtsp://a%40b:p%3A%2F%23%26@192.168.1.8:554/stream?channel=1")

    def test_video_mock_first_frame_and_release(self):
        cv = MagicMock()
        cv.error = RuntimeError
        cap = cv.VideoCapture.return_value
        cap.isOpened.return_value = True
        cap.read.return_value = (True, object())
        cv.waitKey.return_value = ord("q")
        c.show_video(URI, cv)
        cv.imshow.assert_called_once()
        cap.release.assert_called_once()
        cv.destroyAllWindows.assert_called_once()

    def test_video_failure_releases_capture(self):
        cv = MagicMock()
        cv.error = RuntimeError
        cv.VideoCapture.return_value.isOpened.return_value = False
        with self.assertRaises(c.CameraError):
            c.show_video(URI, cv)
        cv.VideoCapture.return_value.release.assert_called_once()

if __name__ == "__main__":
    unittest.main()
