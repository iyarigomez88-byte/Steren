# Video directo en el ASUS · BlackMamba Sentinel 0.3.0

Objetivo: recibir video desde una CCTV-235 autorizada por Wi-Fi/Ethernet, sin conectar ni mantener abierto el Redmi.

## Preparación inicial (solo una vez)

En Steren Home, abre los ajustes de tu CCTV-235. Activa ONVIF y establece las credenciales ONVIF que solicite la cámara. La página oficial del modelo confirma que la contraseña ONVIF se establece en esa sección; no hay una contraseña predeterminada. Conserva la configuración de red habitual y NO restablezcas la cámara. No confundas la contraseña ONVIF con la de tu cuenta Steren.

Conecta la laptop a la misma red local de la cámara. El celular ya no interviene en el transporte de video.

## Instalación en Windows

Necesitas Python 3.10+ y el paquete de escritorio OpenCV. Desde la raíz del repositorio en PowerShell:

```powershell
git pull --ff-only
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-direct.txt
.\outputs\VerCamaraDirecta.cmd
```

Si el comando `py` no existe pero Python está en PATH, sustitúyelo por `python`. También puedes abrir `outputs/VerCamaraDirecta.cmd` con doble clic tras instalar la dependencia. No requiere FFplay, ADB, drivers USB ni scrcpy.

Selecciona exclusivamente la IP de tu cámara; el anuncio de red no certifica su identidad. Ingresa el usuario ONVIF configurado y la contraseña en la terminal (entrada oculta). Si salen varios perfiles, elige por resolución. Cierra el visor con Q o Esc; un corte de video termina la sesión.

## Diagnóstico sin intentar reproducir

```powershell
.\outputs\VerCamaraDirecta.cmd --check
```

Este modo solo comprueba el acceso a Media1, los perfiles de video y la emisión de una URI RTSP; no confirma que la transmisión se pueda abrir.

Si no aparece la cámara, utiliza la URL Device ONVIF previamente confirmada por el descubrimiento existente:

```powershell
node outputs/onvif.cjs
```

Si el descubrimiento sigue vacío, comprueba que ambos equipos se encuentren en la misma LAN, sin aislamiento de clientes o red de invitados. Consulta la IP en tu router; no se prueban puertos ni contraseñas indiscriminadamente.

Puedes introducir la URL resultante de forma interactiva o pasarla con `--device`. Si GetCapabilities no anuncia un servicio Media1 y conoces su URL confirmada, añade `--media-url` (de la misma IP). No se supone que un puerto o una ruta de otro modelo sean válidos.

- Autorización rechazada: revisa que ONVIF esté habilitado, credenciales y reloj del dispositivo. No se intenta eludir autenticación.
- ONVIF correcto pero RTSP no abre: el URI fue obtenido, pero puede existir una diferencia de autenticación, transporte o firmware; envía únicamente el mensaje de error, no la contraseña ni el URI completo.
- OpenCV no inicia: confirma que instalaste la versión de escritorio y no la variante headless.

## Alcance técnico y privacidad

- Descubrimiento WS-Discovery local (TTL 1), selección explícita, SOAP 1.2, WS-Security UsernameToken PasswordDigest y soporte de desafío HTTP Digest.
- El cliente negocia GetCapabilities, GetProfiles y GetStreamUri con Media1. No inventa la ruta RTSP.
- Rechaza servicios externos, redirecciones, credenciales incluidas en URLs recibidas y direcciones de otra IP. Deshabilita proxies para el cliente ONVIF.
- OpenCV abre RTSP/TCP en memoria; no se pasan contraseñas por argumentos de procesos ni se guardan en disco. El visor no guarda video, no tiene audio, no abre un servidor web y no realiza reconocimiento facial.
- HTTP/RTSP pueden viajar sin cifrado en la LAN. Usa una red privada y confiable, preferentemente segmentada; no publiques puertos. El desactivado de logs de OpenCV/FFmpeg es una precaución, no una garantía frente a todas las bibliotecas y versiones.
- Se validó el flujo mediante pruebas unitarias con simulaciones y se comprobó que no se rompe el laboratorio Node.js. Todavía no se ha ejecutado contra la CCTV-235 ni se ha verificado la GUI/decodificación en Windows. No se incluye PTZ en este primer adaptador.

## Referencias

- Modelo y soporte oficial: https://www.steren.com.mx/camara-de-seguridad-wi-fi-ethernet-full-hd-robotizada-con-seguidor-de-movimiento-para-exterior.html
- ONVIF Media Service: https://www.onvif.org/specs/srv/media/ONVIF-Media-Service-Spec-v1912.pdf
- OpenCV Video I/O: https://docs.opencv.org/4.x/d4/d15/group__videoio__flags__base.html
