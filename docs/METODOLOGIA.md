# Metodología — cámara Steren CCTV-235

1. Diagnóstico y vinculación: se observó la red AP y se usó Reparar en Steren Home; se restauró el Bluetooth y se confirmó video en Redmi.
2. Acceso directo: descubrimiento ONVIF respondió; GetProfiles rechazó la autorización. Una ruta RTSP de otro modelo dio 404; no se guardó clave.
3. Prueba de video: ADB capturó la pantalla del Redmi; FFmpeg la sirvió por MJPEG a Chrome en iPad y envió otra salida a FFplay en laptop. El usuario confirmó ambos.
La prueba duró hasta 180 s, sin audio; transmitía toda la pantalla y el enlace local no tenía clave ni cifrado. La vía web por QR sigue sin validar.

Archivos del experimento original: outputs reunía código y diagnósticos; work conservaba herramientas y temporales. El directorio work no se publica.