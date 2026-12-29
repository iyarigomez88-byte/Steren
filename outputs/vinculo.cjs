'use strict'
// Solo informa del estado. No pulsa botones ni guarda el formulario.
const exec=require('node:util').promisify(require('node:child_process').execFile)
const {adb}=require('./config.cjs')
function state(xml){
 const nodes=(xml.match(/<node\s[^>]*>/g)||[]).filter(n=>n.includes('package="com.steren.home"')&&!n.includes('EditText')&&!n.includes('password="true"'))
 const text=nodes.map(n=>n.match(/\stext="([^"]*)"/)?.[1]||'').join(' ')
 if(/Fallo al añadir|Volver a intentar|No se pudo agregar/i.test(text))return 'FALLO'
 if(/CCTV-235/i.test(text)&&/se agregó con éxito|agregad[oa] con éxito|añadido correctamente|se agregó correctamente|agregado correctamente|añadido con éxito/i.test(text))return 'VINCULADA'
 if(/Añadiendo dispositivo|Se está agregando|Buscando Wi-Fi disponible/i.test(text))return 'EN_PROCESO'
 if(/Agregar ahora|Dispositivos listos para agregar/i.test(text))return 'ALTA_AUTOMATICA'
 if(/Active el Bluetooth|Encender Bluetooth/i.test(text))return 'AVISO_BLUETOOTH'
 if(/Seleccionar Wi-Fi/i.test(text))return 'FORMULARIO_WIFI'
 if(/conectar al hotspot|SmartLife|punto de acceso|Ir a conectar/i.test(text))return 'CAMBIO_A_SMARTLIFE'
 if(/Modo AP/i.test(text))return 'GUIA_AP'
 if(/tono de aviso|Oír el tono/i.test(text))return 'MOSTRAR_QR'
 if(/Código QR para cámara/i.test(text))return 'GUIA_QR'
 if(/CCTV-235/i.test(text))return 'MODELO_VISIBLE'
 return 'SIN_CONFIRMAR'
}
async function read(){
 const run=async(...args)=>(await exec(adb,['-d',...args],{encoding:'utf8',timeout:8500,windowsHide:true})).stdout
 const focus=(await run('shell','dumpsys','window')).split('\n').find(l=>l.includes('mCurrentFocus='))||''
 if(/WifiSettingsActivity/.test(focus))return 'AJUSTES_WIFI'
 if(!focus.includes('com.steren.home/'))return 'APP_EN_SEGUNDO_PLANO'
 const result=state(await run('exec-out','uiautomator','dump','/dev/tty'))
 return result==='SIN_CONFIRMAR'&&focus.includes('HotspotConnectActivity')?'CAMBIO_A_SMARTLIFE':result
}
async function watch(){
 const end=Date.now()+120000
 let last=''
 do{
  const current=await read()
  if(current!==last)console.log(new Date().toLocaleTimeString(),current)
  if(current!=='EN_PROCESO')return current==='VINCULADA'?0:1
  last=current
  await new Promise(r=>setTimeout(r,3000))
 }while(Date.now()<end)
 console.log('Sin confirmacion en 120 s. Se detuvo el monitor.')
 return 1
}
if(require.main===module)watch().then(code=>process.exitCode=code).catch(()=>{console.error('No se pudo leer Steren Home por USB.');process.exitCode=2})
module.exports={state,read}




