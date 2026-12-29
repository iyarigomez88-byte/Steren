'use strict'
const {execFile}=require('node:child_process')
const path=require('node:path')
const os=require('node:os')
const fs=require('node:fs')
const file=name=>path.join(__dirname,name)

function run(exe,args,timeout){
 return new Promise(resolve=>{
  execFile(exe,args,{cwd:__dirname,windowsHide:true,timeout,maxBuffer:65536},(err,out,stderr)=>{
   resolve({code:err?.killed?'TIMEOUT':err?.code??0,output:out+'\n'+stderr})
  })
 })
}
function evaluate(group,{code,output}){
 const row=(estado,detalle)=>({grupo:group,estado,detalle})
 if(code==='TIMEOUT')return row('ERROR','Tiempo agotado. Se detuvo solo esta prueba.')
 if(code==='ENOENT'||output.includes('MODULE_NOT_FOUND'))return row('ERROR','Falta el programa o un archivo requerido.')
 if(group==='BLE'){
  if(code===1 && output.includes('No se recibio'))return row('AVISO','Sin anuncio del objetivo. Acerca la laptop o revisa el sufijo con buscar.')
  if(code===5)return row('ERROR','No se pudo confirmar el cierre de la suscripcion.')
  if(code!==0)return row('ERROR','Fallo de Bluetooth ('+code+'). Revisa el adaptador, la distancia y las conexiones activas.')
  const total=[...output.matchAll(/Total: (\d+) notificaciones, (\d+) bytes/g)].pop()
  if(!total||!output.includes('Suscripcion BLE: Success'))return row('ERROR','Suscripcion sin confirmar.')
  const signal=output.match(/RSSI=(-?\d+)/)?.[1]
  const prefix='Suscripcion activa durante la prueba'+(signal?' ('+signal+' dBm)':'')+'. '
  if(!Number(total[2]))return row('AVISO',prefix+'Sin datos espontaneos. No confirma emparejamiento.')
  return row('OK',prefix+total[1]+' mensajes, '+total[2]+' bytes.')
 }
 if(group==='UDP'){
  const failed=[...output.matchAll(/^UDP (\d+) (\w+)/gm)].map(m=>m[1]+' '+m[2])
  const count=(output.match(/^Posible dispositivo:/gm)||[]).length
  if(!failed.length && !code && !count && output.includes('Redmi USB excluido'))return row('AVISO','Solo se recibieron anuncios del telefono conectado por USB.')
  if(failed.length)return row(failed.length>=3?'ERROR':'AVISO','Puertos con fallo: '+failed.join(', ')+'. Anuncios de '+count+' equipos.')
  if(code!==0)return row('ERROR','No se pudo iniciar el receptor UDP.')
  return row(count?'OK':'AVISO',(count===1?'1 equipo con anuncios compatibles.':count+' equipos con anuncios compatibles.')+' Identidad sin confirmar.')
 }
 if(code!==0)return row('ERROR','No se pudo consultar ONVIF. Revisa la red local.')
 const count=(output.match(/^Servicio de video anunciado:/gm)||[]).length
 return row(count?'OK':'AVISO',count?count+' servicios anunciados. Usa buscar para ver las URL.':'Sin respuesta. Comprueba que la camara este en la misma red y ONVIF habilitado.')
}
function next(rows){
 const test=name=>rows.find(r=>r.grupo===name)||{}
 if(test('Archivos').estado==='ERROR')return 'Restaura los archivos indicados. Si falta Radio.exe, usa Compilar.cmd.'
 if(test('Red').estado==='AVISO')return 'Conecta la laptop al router de la camara.'
 if(test('Camara').estado==='OK')return test('ONVIF').estado==='OK'?'Camara en la LAN. Comprueba la URL ONVIF de esa misma IP con node steren.cjs info URL.':'Camara en la LAN. Comprueba Onvif en Ajustes de la CCTV-235. No repitas el emparejamiento.'
 if(test('ONVIF').estado==='OK')return 'Ejecuta node steren.cjs buscar y usa la URL de la camara con node steren.cjs info URL.'
 if(test('ONVIF').estado==='ERROR')return 'Comprueba la conexion de la laptop al router antes de buscar la camara.'
 if(test('BLE').estado==='ERROR')return test('BLE').detalle
 return 'Comprueba la vinculacion en modo AP. El enlace a SmartLife no activa el video. Ethernet es opcional.'
}
async function doctor(id=require('./config.cjs').bleSuffix,json=false,execute=run){
 if(id&&!/^[a-f0-9]{4}$/i.test(id))throw Error('Sufijo BLE invalido. Debe tener cuatro caracteres hexadecimales.')
 const rows=[]
 const add=(grupo,estado,detalle)=>rows.push({grupo,estado,detalle})
 const missing=[...(id?['Radio.exe']:[]),'camara.cjs','onvif.cjs','steren.cjs'].filter(f=>!fs.existsSync(file(f)))
 add('Archivos',missing.length?'ERROR':'OK',missing.length?'Faltan '+missing.join(', '):'Componentes presentes. Node '+process.version)
 const net=Object.values(os.networkInterfaces()).flat().filter(n=>!n.internal&&n.family==='IPv4')
 add('Red',net.length?'OK':'AVISO',net.length+' interfaces IPv4 externas al bucle local.')
 if(!json)console.log('Doctor | CCTV-235 | Comprobando la conexion local...')
 if(!id){add('BLE','AVISO','Sin sufijo BLE configurado; no se intentó conectar a un dispositivo.');if(!json)console.log('[AVISO] BLE omitido: no hay objetivo configurado.')}
 const ip=await require('./lan.cjs').check().catch(()=>null)
 if(ip)add('Camara','OK','CCTV-235 responde en '+ip+' con la MAC esperada.')
 if(!json&&ip)console.log('[OK] CCTV-235 en '+ip)
 const discovery=['ONVIF',process.execPath,['onvif.cjs'],12000]
 const jobs=ip?[discovery]:[
  ...(id?[['BLE',file('Radio.exe'),[id,'5'],75000]]:[]),
  discovery,
  ['UDP',process.execPath,['camara.cjs','escuchar','10'],34000]
 ]

 await Promise.all(jobs.map(async ([group,exe,args,ms])=>{
  let result
  try{const raw=await execute(exe,args,ms)
   if(ip&&group==='ONVIF')raw.output=raw.output.split('\n').filter(line=>!line.startsWith('Servicio de video anunciado:')||line.includes('://'+ip+'/')||line.includes('://'+ip+':')).join('\n')
   result=evaluate(group,raw)
   if(ip&&group==='ONVIF'&&result.estado==='AVISO')result.detalle='La camara responde en la red pero no anuncio ONVIF.'
  }
  catch{result={grupo:group,estado:'ERROR',detalle:'No se pudo completar esta prueba.'}}
  rows.push(result)
  if(!json)console.log('['+result.estado+'] '+group+' - '+result.detalle)
 }))
 const exit=rows.some(r=>r.estado==='ERROR')?2:rows.some(r=>r.estado==='AVISO')?1:0
 const paso=next(rows)
 if(json)console.log(JSON.stringify({siguiente:paso,fecha:new Date().toISOString(),codigo:exit,pruebas:rows},null,2))
 else {
  for(const r of rows.slice(0,2))console.log('['+r.estado+'] '+r.grupo+' - '+r.detalle)
  console.log(['Pruebas correctas','Diagnostico con avisos','Diagnostico con errores'][exit]+'. El diagnostico no prueba acceso al video.')
 }
 if(!json)console.log("Siguiente paso: "+paso)
 return exit
}
if(require.main===module){
 const args=process.argv.slice(2)
 doctor(args.find(x=>x!=='--json'),args.includes('--json')).then(code=>process.exitCode=code).catch(e=>{console.error(e.message);process.exitCode=2})
}
module.exports={doctor,evaluate,run,next}




