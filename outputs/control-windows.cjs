'use strict'

const { spawn } = require('node:child_process')

const MODES = new Set(['--solo-ver', '--pantalla-completa', '--verificar', '--ayuda'])
const HELP = `BlackMamba Sentinel | Control USB
Uso: npm run camera:control -- [--solo-ver] [--pantalla-completa]
     npm run camera:control -- --verificar
Conecta un solo Android autorizado por USB y abre Steren Home.
El control refleja la pantalla completa del teléfono, no el flujo RTSP.
Cierra la ventana para desconectar. No graba ni transmite por la red.
Instalación de scrcpy: winget install --exact Genymobile.scrcpy`

function buildLaunch(argv = [], env = process.env) {
  for (const arg of argv) {
    if (!MODES.has(arg)) throw Error('Opción no admitida: ' + arg)
  }
  if (new Set(argv).size !== argv.length) throw Error('Opciones repetidas.')
  if (argv.includes('--ayuda')) return { help: true }
  const verify = argv.includes('--verificar')
  if (verify && argv.length !== 1) throw Error('--verificar debe usarse por separado.')
  const args = verify ? ['--version'] : [
    '--select-usb',
    '--no-audio',
    '--no-clipboard-autosync',
    '--max-size=1920',
    '--max-fps=30',
    '--window-title=BlackMamba Sentinel - Steren'
  ]
  if (!verify && argv.includes('--solo-ver')) args.push('--no-control')
  if (!verify && argv.includes('--pantalla-completa')) args.push('--fullscreen')
  const childEnv = { ...env }
  // No heredar un selector que pueda apuntar a otro dispositivo.
  delete childEnv.ANDROID_SERIAL
  if (env.STEREN_ADB) childEnv.ADB = env.STEREN_ADB
  return { file: env.STEREN_SCRCPY || 'scrcpy', args, env: childEnv }
}

async function run(argv = process.argv.slice(2), env = process.env, spawnImpl = spawn) {
  const launch = buildLaunch(argv, env)
  if (launch.help) {
    console.log(HELP)
    return Promise.resolve(0)
  }
  return new Promise(resolve => {
    const child = spawnImpl(launch.file, launch.args, {
      env: launch.env, stdio: 'inherit', shell: false
    })
    child.once('error', error => {
      if (error.code === 'ENOENT') {
        console.error('No se encontró scrcpy. Instálalo con winget install --exact Genymobile.scrcpy y abre otra terminal.')
      } else {
        console.error('No se pudo iniciar scrcpy:', error.code || error.message)
      }
      resolve(1)
    })
    child.once('close', (code, signal) => {
      if (code !== 0) console.error('Sesión cerrada o fallida. Revisa el mensaje de scrcpy, la depuración USB y el cable de datos.')
      resolve(code ?? (signal ? 1 : 0))
    })
  })
}
if (require.main === module) {
  run().then(code => { process.exitCode = code }).catch(error => {
    console.error(error.message)
    process.exitCode = 2
  })
}
module.exports = { buildLaunch, run }
