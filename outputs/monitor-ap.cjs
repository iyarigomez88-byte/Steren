'use strict'
const {status,ssid}=require('./enlace.cjs')
const {read}=require('./vinculo.cjs')
const {isIPv4}=require('node:net')
function tracker(){
 let home,ap=false,returned=false,other=false,auto=false,hotspot=false
 return {
  screen(app){
   if(app==='ALTA_AUTOMATICA')auto=true
   if(app==='CAMBIO_A_SMARTLIFE')hotspot=true
  },
  update(s){
   if(ssid&&s.name===ssid&&!s.target)other=true
   if(!s.name||!isIPv4(s.ip)||s.ip==='0.0.0.0')return 'SIN_IP'
   if(s.target){ap=true;return 'AP_CONFIRMADO'}
   if(ssid&&s.name===ssid)return 'AP_DISTINTO'
   if(!home&&!ap&&s.frequency>=2400&&s.frequency<=2500)home=s.name
   if(ap&&home===s.name&&s.frequency>=2400&&s.frequency<=2500)returned=true
   return s.frequency>=4900?'WIFI_5_GHZ':s.name===home?'WIFI_2_4_GHZ':'OTRA_RED'
  },
  report(app){
   if(app==='VINCULADA')return 'La app confirmo la vinculacion. Verifica ONVIF con doctor.'
   if(other)return 'Se observo el mismo nombre de AP con otra direccion o sin identificacion. No envies credenciales.'
   if(!ap&&auto)return 'Aparecio el alta automatica sin confirmar el AP. Cancela la cuenta regresiva y conserva el modo AP.'
   if(!ap&&hotspot)return 'La app pidio el punto de acceso pero no se observo la conexion. Busca '+ssid+' en los ajustes Wi-Fi.'
   if(!ap)return 'No se observo el salto al AP durante la muestra. Esto no descarta una conexion anterior.'
   return returned?'Se observo el AP y el regreso a 2.4 GHz. Falta confirmacion de la app.':'El AP asigno una IP. Aun no se observo el regreso a la red de casa.'
  }
 }
}
async function monitor(seconds=120){
 if(!Number.isInteger(seconds)||seconds<5||seconds>600)throw Error('Usa entre 5 y 600 segundos.')
 const t=tracker(),until=Date.now()+seconds*1000
 let last='',app='',pending=null,next=0,errors=0
 while(Date.now()<until){
  try{
   const s=status()
   const net=t.update(s)
   if(!pending&&Date.now()>=next){
    pending=read().then(v=>{app=v;t.screen(v)},()=>{app='LECTURA_NO_DISPONIBLE'}).finally(()=>{pending=null;next=Date.now()+1500})
   }
   const row=net+' | '+(app||'CONSULTANDO_APP')
   if(row!==last)console.log(new Date().toLocaleTimeString(),row)
   last=row
   errors=0
   if(['VINCULADA','FALLO'].includes(app))break
  }catch{
   if(++errors>=3)throw Error('USB no disponible tras tres intentos.')
  }
  await new Promise(r=>setTimeout(r,850))
 }
 await pending
 console.log('App:',app||'SIN_CONFIRMAR')
 console.log(t.report(app))
 return app==='VINCULADA'?0:1
}
module.exports={monitor,tracker}

