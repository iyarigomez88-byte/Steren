# Cronología del proyecto

Horas locales aproximadas. Los hitos de las 23:00 proceden del chat anterior; los de las 02:00, de las pruebas registradas. No todos los pasos tienen hora exacta.

## 28 de diciembre, 23:00
- 23:14: conectamos el Redmi al punto de acceso de la cámara; respondió, pero RTSP y HTTP rechazaron la conexión.
- 23:18: revisamos referencias de Tuya y ONVIF y reforzamos el programa. Ninguna confirmó compatibilidad específica con la CCTV-235.
- 23:25–23:33: detectamos interferencia del asistente de Bluetooth y reparamos la vinculación en modo AP. La cámara quedó vinculada y mostró video HD en el celular.
- Desde 23:40 y durante las horas siguientes: ONVIF respondió al descubrimiento, pero la autenticación devolvió NotAuthorized; una ruta RTSP de otro modelo devolvió 404. El video directo quedó pendiente.

## 29 de diciembre, 02:00
- 02:14: vimos en la laptop la pantalla de Steren del Redmi por USB/ADB y FFplay. Era un puente temporal, no video directo.
- 02:19: probamos barras sintéticas en el iPad. Después restringimos la regla de FFmpeg al iPad de prueba.
- 02:30: confirmamos imagen en iPad y laptop mediante el puente. Duraba hasta 180 segundos, sin audio; reflejaba toda la pantalla del Redmi y el enlace local no tenía contraseña ni cifrado.