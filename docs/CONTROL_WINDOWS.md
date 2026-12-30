# Control interactivo USB · BlackMamba Sentinel

## Arranque

1. Conserva la vinculación de la CCTV-235 en Steren Home del Redmi.
2. En Windows instala scrcpy desde el proyecto oficial de Genymobile, si no lo tienes:

   ```powershell
   winget install --exact Genymobile.scrcpy
   ```

   Abre otra terminal para que se actualice el PATH. Node.js 20+ es un requisito del lanzador.
3. Conecta por cable de datos únicamente tu Redmi. Si Android solicita autorización ADB, confirma solo en tu propio dispositivo; no se elude esa protección.
4. Desbloquea el Redmi y abre la vista en vivo de la cámara en Steren Home. Usa el mouse del ASUS dentro de la ventana para pulsar las funciones que la aplicación exponga (por ejemplo, PTZ si está disponible en el equipo). El control es interactivo, no una secuencia de coordenadas automatizada.
5. Desde la raíz del repositorio ejecuta:

   ```powershell
   npm run camera:control
   ```

   Alternativamente, abre `outputs\ControlCamara.cmd` desde el Explorador.

## Modos y diagnóstico

| Comando | Propósito |
| --- | --- |
| `npm run camera:control -- --verificar` | Comprueba que scrcpy puede iniciarse, sin abrir una sesión de cámara. |
| `npm run camera:control -- --solo-ver` | Espejo sin control de entradas. |
| `npm run camera:control -- --pantalla-completa` | Modo pantalla completa. |
| `npm run camera:control -- --ayuda` | Ayuda local. |

Si scrcpy no se encuentra en PATH, puedes establecer `$env:STEREN_SCRCPY` a la ruta de su ejecutable oficial. Si ya tenías ADB en otra ubicación, `STEREN_ADB` se usa como ruta ADB para scrcpy. No se instalan dependencias automáticamente.

- Sin dispositivo: revisa el cable USB de datos, los controladores y la depuración USB.
- Dispositivo no autorizado: acepta el diálogo en el Redmi propio si aparece.
- Varios dispositivos: desconecta los demás dispositivos USB.
- Video visible pero el mouse no responde: algunos Redmi restringen la inyección de entradas. Revisa la configuración oficial de depuración USB del modelo y la FAQ de scrcpy; no se eluden restricciones del sistema.
- Si la cámara no aparece en Steren Home, comprueba su conexión habitual antes de abrir scrcpy.

## Alcance y seguridad

La sesión usa exclusivamente selección USB, sin audio, sin sincronización automática del portapapeles ni grabación automática. Refleja la pantalla completa del Redmi, no únicamente la cámara: evita abrir contenido privado mientras la sesión esté activa. Cierra la ventana o desconecta el cable cuando termines. No activa ADB por Wi-Fi ni abre puertos de video en la LAN.

Este adaptador no cambia las credenciales ONVIF ni repara la autenticación directa. No promete acceso a controles que la aplicación oficial no tenga. El puente previo ADB/FFmpeg sí mostró video; el control interactivo mediante scrcpy queda por probar físicamente.

Referencia: https://github.com/Genymobile/scrcpy
