/* Node.js 20+, sin paquetes externos. */
const {execFileSync}=require('node:child_process')
const udp=require('node:dgram')
const net=require('node:net')
const local=ip=>net.isIPv4(ip)&&/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip)
function wifi(){
  function leer(tipo){
    try{return execFileSync('netsh',['wlan','show',tipo],{timeout:6000,encoding:'latin1'})}
    catch{return ''}
  }
  const datos=leer('interfaces')
  console.log('Banda de la PC:',datos.match(/(?:Banda|Band)\s*:\s*([\d.,]+\s*GHz)/i)?.[1]||'no disponible')
  const redes=leer('networks')
  const posibles=redes.split(/\r?\n/).filter(s=>/^\s*SSID \d+\s*:\s*(Steren|SmartLife|Tuya|IPC|SmartCamera)/i.test(s))
  console.log(!redes?'Consulta Wi-Fi no disponible.':'Redes posibles de emparejamiento por nombre: '+posibles.length)
}
function escuchar(segundos){
  const vistos=new Set(), sockets=[]
  let phone
  try {
    const bridge=require.resolve("./enlace.cjs")
    if(process.env.STEREN_ADB)
      phone=require(bridge).status().ip
  } catch {}
  console.log('Escucha pasiva de anuncios compatibles con Tuya durante',segundos,'s. Una IP no identifica por si sola la camara.')
  for(const port of [6666,6667,7000]){
    const s=udp.createSocket('udp4')
    s.on('error',e=>{console.error('UDP',port,e.code);process.exitCode=1})
    s.on('message',(b,r)=>{
      if(b.length<18||!local(r.address)||![0x55aa,0x6699].includes(b.readUInt32BE())||vistos.has(r.address))return
      vistos.add(r.address)
      if(phone===r.address){console.log('Redmi USB excluido del conteo de camaras.');return}
      console.log('Posible dispositivo:',r.address,'UDP',port)
    })
    s.bind(port,()=>sockets.push(s))
  }
  setTimeout(()=>{
    sockets.forEach(s=>s.close())
    if(!vistos.size) console.log('Sin anuncios reconocidos. Esto no descarta una conexion Wi-Fi.')
  },segundos*1000)
}
function probar(ip,port){
  if(!local(ip)||!Number.isInteger(port)||port<1||port>65535)throw Error('Indica una IPv4 privada y un puerto valido.')
  return new Promise((resolve,reject)=>{
    const s=net.createConnection({host:ip,port})
    let datos=''
    const timer=setTimeout(()=>s.destroy(Error('Sin respuesta en 4 segundos')),4000)
    s.once('connect',()=>s.write('OPTIONS * RTSP/1.0\r\nCSeq: 1\r\n\r\n'))
    s.on('data',b=>{
      datos+=b.toString('latin1')
      if(datos.includes('\r\n')){
        const m=/^RTSP\/\d\.\d (\d{3})\b/.exec(datos)
        if(m)resolve('Respuesta RTSP '+m[1]+(m[1]==='401'?' (requiere autenticacion)':''))
        else reject(Error('Respuesta sin cabecera RTSP valida'))
        s.destroy()
      }else if(datos.length>4096)s.destroy(Error('Cabecera demasiado larga'))
    })
    s.once('error',reject)
    s.once('close',()=>{clearTimeout(timer);reject(Error('Conexion cerrada sin respuesta completa'))})
  })
}
async function main([modo='escuchar',valor,puerto]){
  if(modo==='rtsp')return console.log(await probar(valor,Number(puerto??554)))
  if(modo==='escuchar'&&/^([1-9]\d{0,2})$/.test(valor??'60')){
    wifi()
    return escuchar(Number(valor??60))
  }
  throw Error('Uso: node camara.cjs escuchar [segundos] | rtsp IP [puerto]')
}
if(require.main===module)main(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1})
module.exports={probar,local}


