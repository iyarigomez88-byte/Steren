# 🐍 Steren Lab · BlackMamba

> El conocimiento se convierte en ingeniería cuando una hipótesis puede ponerse a prueba.

**Autor:** Iyari Cancino Gómez · BlackMamba  
**Proyecto independiente, experimental y no afiliado a Steren.**  
**Versión 0.3.0 — laboratorio local, no sistema de vigilancia listo para producción.**

Una cámara Steren CCTV-235 motivó un experimento de interoperabilidad entre Android, Windows, iPadOS, Bluetooth LE, Wi-Fi, ONVIF y herramientas de video. De ahí nace un laboratorio reproducible y la propuesta **BlackMamba Sentinel**, una futura plataforma de seguridad modular, local y multiplataforma.

## Resultados del experimento

| Objetivo | Estado |
| --- | --- |
| Vinculación y vista HD en Steren Home (Redmi) | Confirmados por el usuario |
| Descubrimiento ONVIF | Detectado |
| Video directo por ONVIF/RTSP | No validado; autorización rechazada o ruta incorrecta |
| Vista en laptop e iPad mediante puente ADB/FFmpeg | Confirmada por el usuario, temporal |
| Pruebas automatizadas de lógica local | 54/54 en Node.js 24 + 16/16 en Python 3.12; 70 totales |

El puente capturaba toda la pantalla del Redmi hasta 180 segundos, sin audio. La conexión local no estaba cifrada ni autenticada. No se distribuye un servidor de video operativo en esta versión.

## Arquitectura del laboratorio

```mermaid
flowchart LR
    C[Cámara propia] --> A[App Android]
    A --> U[ADB autorizado]
    U --> F[FFmpeg experimental]
    F --> L[Vista laptop]
    F --> I[Vista iPad]
    C -. descubrimiento .-> O[ONVIF / BLE / UDP]
    O --> D[Doctor]
    U --> D
    E[Archivo local autorizado] --> H[SHA-256]
```

- **Diagnóstico:** estado BLE, descubrimiento ONVIF, escucha UDP y verificación de LAN.
- **Vinculación:** monitor de la app y el AP mediante ADB, con validaciones de identidad y restauración de perfil temporal.
- **Integridad:** huella SHA-256 de un archivo local, sin copiarlo, transmitirlo ni revelar su ruta en el resultado.
- **Configuración:** identificadores del equipo definidos localmente por el operador; no incluidos en el código.
- **Historia:** cronología, metodología y límites de la prueba original.

## Inicio rápido

Requiere Node.js 20 o superior. Las pruebas no usan hardware ni requieren instalar dependencias. Las funciones BLE y varias de red fueron diseñadas para Windows. ADB es opcional y requiere autorización del dispositivo.

```bash
git clone https://github.com/iyarigomez88-byte/Steren.git
cd Steren
npm test
```

En tu propia red y con permiso de sus administradores:

```bash
npm run doctor
npm run doctor:json
```

Para BLE en Windows, compila `outputs/Compilar.cmd` con las referencias WinRT disponibles y configura el sufijo de **tu** equipo. No se distribuyen ejecutables. El doctor no conecta por BLE sin un sufijo explícito.

| Variable de entorno | Uso |
| --- | --- |
| STEREN_ADB | Ruta a ADB si no está en PATH |
| STEREN_AP_SSID | Nombre del AP autorizado |
| STEREN_AP_BSSID | MAC del AP en formato de seis octetos separados por dos puntos |
| STEREN_CAMERA_MAC | MAC de la cámara en el mismo formato |
| STEREN_CAMERA_IP | IPv4 privada de la cámara (opcional) |
| STEREN_BLE_SUFFIX | Cuatro dígitos hexadecimales del dispositivo BLE (opcional) |

No pongas valores reales en el repositorio. Define las variables en tu sesión local. El monitor AP requiere el SSID y BSSID configurados; el script de enlace activo modifica temporalmente la conexión del teléfono, por lo que solo debe ejecutarse deliberadamente con el dispositivo autorizado.

Huella de integridad local:

```bash
npm run evidence:hash -- archivo-local.bin
```

El digest sirve para comparar archivos byte a byte; por sí solo no demuestra autoría, fecha de captura ni cadena de custodia.

## Video directo sin celular desde el ASUS (0.3.0 experimental)

Nuevo adaptador ONVIF/RTSP con Python y OpenCV. Activa ONVIF en los ajustes de la cámara y configura una contraseña propia. Conecta el ASUS a la misma red de la CCTV-235. No es necesario tener el Redmi conectado una vez completada la configuración.

```powershell
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-direct.txt
.\outputs\VerCamaraDirecta.cmd
```

Selecciona tu cámara, introduce las credenciales ONVIF de manera privada y elige un perfil de video. No se almacenan las credenciales ni se graba el video. Las pruebas del adaptador son simuladas: falta validar que la CCTV-235 entrega y decodifica video directo en el ASUS. Para diagnóstico, pasos detallados y limitaciones, consulta [Video directo](docs/VIDEO_DIRECTO.md). El control PTZ aún no está incluido.

## Control interactivo desde Windows (0.2.0, puente USB alternativo)

Usa el Redmi ya vinculado por USB/ADB como puente para manejar Steren Home con el mouse y teclado del ASUS. No requiere reiniciar la vinculación de la CCTV-235. Instala [scrcpy desde su distribución oficial](https://github.com/Genymobile/scrcpy), si todavía no lo tienes:

```powershell
winget install --exact Genymobile.scrcpy
```

Abre otra terminal, conecta únicamente tu Redmi por USB, mantenlo desbloqueado, abre Steren Home y selecciona tu cámara. Desde la raíz del proyecto ejecuta:

```powershell
npm run camera:control
```

También puedes dar doble clic a `outputs/ControlCamara.cmd`. Consulta la [guía de control y diagnóstico](docs/CONTROL_WINDOWS.md) para modos de operación y limitaciones.

El nuevo lanzador ha sido probado con procesos simulados; queda pendiente validar la sesión scrcpy en el ASUS real. No sustituye ONVIF/RTSP directo ni contiene reconocimiento facial. No abre un servidor LAN ni graba automáticamente.

## De laboratorio a producto: BlackMamba Sentinel

| Fase | Entrega |
| --- | --- |
| 0 · Base | Prototipo, pruebas, configuración, documentación e integridad local |
| 1 · Adaptadores | Contrato común para fuentes autorizadas; validar ONVIF y RTSP documentados |
| 2 · Video | Captura fiable, reconexión, autenticación y cifrado |
| 3 · Evidencia | Registro de eventos, exportación verificable, retención y borrado |
| 4 · Interfaz | Panel local responsive, alertas y gestión de permisos |
| 5 · Comercialización | Pilotos, compatibilidad real, soporte, revisión legal y costos |

La monetización es una hipótesis de negocio, no un ingreso comprobado. No se promete compatibilidad con todos los fabricantes. La plataforma se centra en detección, registro y alertas, no en mecanismos de daño físico.

## Documentación

- [Cronología](docs/CRONOLOGIA.md)
- [Metodología](docs/METODOLOGIA.md)
- [Roadmap original](docs/ROADMAP.md)
- [Registro del prototipo](docs/PROTOCOLO_EXPERIMENTAL.md)
- [Política de seguridad](SECURITY.md)

**Principio:** privacidad desde el diseño, mínima exposición de red, consentimiento y control local. Solo equipos, grabaciones y redes que se tenga autorización para administrar.

La política de licencia comercial aún debe definirla el autor; la disponibilidad pública del código no constituye por sí sola una licencia de reutilización.
