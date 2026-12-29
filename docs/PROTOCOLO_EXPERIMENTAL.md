# Cámara Steren CCTV-235 — README

El primer objetivo fue hacer funcionar la cámara; el segundo, acceder al video. Después exploramos la vista en laptop e iPad.

Proyecto ligero para ver la cámara en la laptop y, si es posible, en un iPad viejo, con control y privacidad. Corte: 29 de diciembre de 2026.

## Resultados comprobados
- La CCTV-235 quedó vinculada en Steren Home por reparación en modo AP y mostró video en el Redmi.
- ONVIF respondió al descubrimiento, pero GetProfiles devolvió NotAuthorized; la causa sigue sin identificar.
- RTSP directo no quedó validado: una ruta de otro modelo devolvió 404. No implica clave incorrecta.
- Puente temporal probado: Steren en Redmi por USB/ADB, FFmpeg, Chrome en iPad y FFplay en laptop. El usuario confirmó video en ambos.

## Límites y privacidad
El puente captura toda la pantalla del Redmi, no video directo. Requiere teléfono conectado y Steren abierto; puede mostrar otras pantallas.
La prueba duró hasta 180 s, sin audio; se corta al desconectar. El enlace local no tenía contraseña ni cifrado.
Se deshabilitaron reglas amplias de FFmpeg y se creó  una regla limitada al iPad de prueba y TCP 8899. Verificar su estado e IP antes de reutilizarla.

## Alternativa y archivos
La guía oficial propone visualización web por QR. Tuya/SmartLife Web se abrió, pero la compatibilidad con esta cámara e iPad sigue sin verificar.
El experimento original guardaba código en outputs y herramientas temporales en work. El repositorio no incluye work, binarios ni grabaciones.
Ver METODOLOGIA.md y ROADMAP.md. Manual: https://descargas.steren.com.mx/CCTV-235-instr.pdf