const local=ip=>require('./camara.cjs').local(ip)
const {spawn}=require('node:child_process')
const path=require('node:path')
async function consultar(url,request=fetch){
 const u=new URL(url)
 if(!local(u.hostname)||!['http:','https:'].includes(u.protocol)||u.username||u.password||u.search||u.hash) throw Error('Se requiere la URL ONVIF local sin credenciales.')
 const ns='http://www.onvif.org/ver10/device/wsdl'
 const op='GetDeviceInformation'
 const body='<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope" xmlns:t="'+ns+'"><s:Body><t:'+op+'/></s:Body></s:Envelope>'
 const r=await request(u,{method:'POST',redirect:'error',signal:AbortSignal.timeout(5000),headers:{'Content-Type':'application/soap+xml; charset=utf-8; action="'+ns+'/'+op+'"'},body})
 if([401,403].includes(r.status)) return 'El servicio exige autorizacion (HTTP '+r.status+').'
 let xml=''
 for await(const chunk of r.body||[]){
  xml+=Buffer.from(chunk).toString()
  if(xml.length>65536)throw Error('Respuesta demasiado grande')
 }
 if(/NotAuthorized|FailedAuthentication/i.test(xml))return 'ONVIF requiere autenticacion.'
 if(!r.ok||!/<(?:\w+:)?GetDeviceInformationResponse\b/.test(xml))throw Error('Sin respuesta valida de identidad ONVIF. HTTP '+r.status)
 return ['Manufacturer','Model','FirmwareVersion'].map(k=>{
  const m=xml.match(new RegExp('<(?:\\w+:)?'+k+'>([^<]{1,120})<'))
  return k+' = '+(m?m[1].replace(/[\x00-\x1f]/g,''):'sin dato')
 }).join('\n')
}
if(require.main===module){
 const [, ,cmd,url]=process.argv
 if(cmd==='monitor-ap')require('./monitor-ap.cjs').monitor(url===undefined?120:Number(url)).then(code=>process.exitCode=code).catch(e=>{console.error(e.message);process.exitCode=2})
 else if(cmd==='doctor')require('./doctor.cjs').doctor(process.argv.slice(3).find(a=>a!=='--json'),process.argv.includes('--json')).then(code=>process.exitCode=code).catch(e=>{console.error(e.message);process.exitCode=2})
 else if(cmd==='info'&&url)consultar(url).then(console.log).catch(e=>{console.error(e.cause?.message||e.message);process.exitCode=1})
 else if(!cmd||cmd==='buscar'){
  for(const [file,args] of [['Radio.exe',[]],[process.execPath,['onvif.cjs']],[process.execPath,['camara.cjs','escuchar','12']]]){
   const p=spawn(path.resolve(__dirname,file),args,{cwd:__dirname,stdio:'inherit'})
   p.on('error',e=>{console.error(e.message);process.exitCode=1})
   p.on('exit',code=>{if(code)process.exitCode=1})
  }
 }else console.log('node steren.cjs doctor [SUFIJO_BLE] [--json] | monitor-ap [segundos] | buscar | info URL_ONVIF')
}
module.exports={consultar}


