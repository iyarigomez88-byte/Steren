'use strict'
const {spawnSync}=require('node:child_process')
const {adb,ssid,bssid}=require('./config.cjs')
const local=ip=>require('./camara.cjs').local(ip)
const wait=ms=>Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,ms)
function shell(args,input){
 const r=spawnSync(adb,['-d','shell',...args],{input:input||'',encoding:'utf8',timeout:8000,maxBuffer:65536,windowsHide:true})
 if(r.error)throw r.error
 if(r.status!==0&&!['ping','nc'].includes(args[0]))throw Error('Fallo ADB en '+args.slice(0,3).join(' ')+'. Comprueba USB y autorizacion.')
 return (r.stdout+' '+r.stderr).trim()
}
const wifi=(...args)=>shell(['cmd','wifi',...args])
function parseStatus(s){
 const name=s.match(/\bSSID: "([^"]+)"/)?.[1]
 const ip=s.match(/\bIP: \/([\d.]+)/)?.[1]
 const mac=s.match(/\bBSSID: ([a-f0-9:]{17})/i)?.[1]?.toLowerCase()
 return {name,ip,target:!!(ssid&&bssid&&name===ssid&&mac===bssid),frequency:Number(s.match(/Frequency: (\d+)/)?.[1])||0}
}
const status=()=>parseStatus(wifi('status'))
function fresh(s){
 if(!ssid||!bssid)return false
 return s.split('\n').some(line=>{
  const [mac,freq,,age,name,...flags]=line.trim().split(/\s+/)
  return mac?.toLowerCase()===bssid&&name===ssid&&+freq>=2412&&+freq<=2484&&+age>=0&&+age<60&&flags.join('')==='[ESS]'
 })
}
function profile(){
 const data=wifi('list-networks')
 if(!/Network Id|NetworkId/i.test(data))throw Error('Lista de redes no disponible. No se modificaron perfiles.')
 const ids=new Set(data.split('\n').filter(l=>l.trim().split(/\s+/)[1]===ssid).map(l=>l.trim().split(/\s+/)[0]))
 if(ids.size>1)throw Error('Hay perfiles duplicados. Se conservan.')
 return [...ids][0]
}
function center(xml,name){
 const hits=[]
 for(const node of xml.match(/<node\s[^>]*>/g)||[]){
  if(!node.includes('package="com.android.settings"')||!node.includes('class="android.widget.TextView"'))continue
  if(node.match(/\stext="([^"]*)"/)?.[1]!==name)continue
  const b=node.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/)
  if(b&&+b[3]>+b[1]&&+b[4]>+b[2])hits.push([Math.floor((+b[1]+ +b[3])/2),Math.floor((+b[2]+ +b[4])/2)])
 }
 return hits.length===1?hits[0]:null
}
function reselect(name){
 shell(['am','start','-a','android.settings.WIFI_SETTINGS'])
 wait(1800)
 for(let i=0;i<2;i++){
  const pos=center(shell(['uiautomator','dump','/dev/tty']),name)
  if(!pos||!/mCurrentFocus=.*WifiSettingsActivity/.test(shell(['dumpsys','window'])))return
  shell(['input','tap',...pos.map(String)])
  wait(3500)
  if(status().name===name)return
 }
}
function restore(start,id,io={status,profile,wait,reselect,forget:n=>wifi('forget-network',n)}){
 const now=io.profile()
 if(now!==undefined){
  if(!id||now!==id||!/^\d+$/.test(id))throw Error('El perfil cambio. No se elimino ninguna red.')
  io.forget(id)
 }
 for(let i=0;i<14;i++){
  const s=io.status()
  if(s.name===start.name&&local(s.ip)&&!io.profile())return
  if(i===6)io.reselect(start.name)
  io.wait(1000)
 }
 throw Error('No se confirmo la restauracion del Wi-Fi. Revisa el Redmi.')
}
function test(){
 if(!ssid||!bssid)throw Error('Configura STEREN_AP_SSID y STEREN_AP_BSSID para tu propia cámara antes de conectar.')
 const start=status()
 if(!start.name||!local(start.ip)||start.name===ssid)throw Error('Conecta el Redmi a la red habitual.')
 if(profile())throw Error('Ya hay un perfil para el punto de acceso. Se conserva.')
 wifi('start-scan')
 for(let i=0;i<5;i++){
  wait(1800)
  if(fresh(wifi('list-scan-results')))break
  if(i===4)throw Error('No hay anuncio reciente del AP esperado. Sin cambios.')
 }
 let id
 try{
  const msg=wifi('connect-network',ssid,'open','-d','-b',bssid)
  id=profile()
  if(/exception|denied|failed/i.test(msg))throw Error('Android rechazo la conexion.')
  for(let i=0;i<18;i++){
   wait(1000)
   if(!id)id=profile()
   const s=status()
   if(!s.target||!local(s.ip)||s.ip===start.ip)continue
   const gw=shell(['ip','-4','route','show','table','all']).match(/default via ([\d.]+) dev wlan0/)?.[1]
   if(!local(gw)||gw.split('.').slice(0,3).join('.')!==s.ip.split('.').slice(0,3).join('.'))continue
   console.log('Enlace confirmado. IP:',s.ip,'Puerta de enlace:',gw)
   const p=shell(['ping','-I','wlan0','-c','2','-W','1',gw])
   console.log(p.match(/\d+ packets transmitted[^\n]*/)?.[0]||'Sin respuesta ICMP')
   for(const [port,req] of [[554,'OPTIONS * RTSP/1.0\r\nCSeq: 1\r\n\r\n'],[80,'HEAD / HTTP/1.0\r\nHost: '+gw+'\r\n\r\n']]){
    const current=status()
    if(!current.target||current.ip!==s.ip)throw Error('Cambio de red durante la prueba.')
    const r=shell(['nc','-s',s.ip,'-w','2','-W','2','-q','2',gw,String(port)],req)
    console.log(port,r.match(/(?:RTSP|HTTP)\/\d\.\d \d{3}|Connection refused|timed out|unreachable/i)?.[0]||'Sin respuesta verificable')
   }
   return
  }
  throw Error('No se confirmo una IP en el AP.')
 }finally{
  restore(start,id)
  console.log('Red original restaurada.')
 }
}
if(require.main===module)try{test()}catch(e){console.error(e.message);process.exitCode=1}
module.exports={status,parseStatus,fresh,profile,center,restore,ssid}
