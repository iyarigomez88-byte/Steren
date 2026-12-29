const {execFileSync}=require('node:child_process')
const path=require('node:path')
const {adb}=require('./config.cjs')
function run(...args) {
  return execFileSync(adb,args,{encoding:'utf8',timeout:8000,windowsHide:true}).trim()
}
function estado(){
  const usb=run('devices','-l').split(/\r?\n/).slice(1).filter(x=>x.trim()&&!x.split(/\s/)[0].includes(':'))
  if (!usb.length) return 'Esperando depuracion USB.'
  if (usb.length!==1) return 'Conecta solo el Redmi por USB.'
  const status=usb[0].split(/\s+/)[1]
  if(status==='unauthorized')return 'Acepta la solicitud de depuracion USB en el Redmi.'
  if(status!=='device')return 'USB sin conexion activa.'
  const shell=(...args)=>run('-d','shell',...args)
  const model=shell('getprop','ro.product.model')
  const apps=shell('pm','list','packages','steren')
  return 'Android conectado: '+model+'\n'+(apps||'Sin paquetes con Steren en el nombre.')
}
try {console.log(estado())}catch(e){console.error('No se pudo consultar ADB:',e.code||e.status);process.exitCode=1}
