'use strict'
const exec=require('node:util').promisify(require('node:child_process').execFile)
const {local}=require('./camara.cjs')
const {mac,boundIp}=require('./config.cjs')
function locate(table){
 if(!mac)return null
 const rows=new Set()
 for(const line of table.toLowerCase().split(/\r?\n/)){
  const [ip,hardware]=line.trim().split(/\s+/)
  if(hardware===mac&&local(ip))rows.add(ip)
 }
 return rows.size===1?[...rows][0]:null
}
async function check(){
 const read=async()=>locate((await exec('arp.exe',['-a'],{windowsHide:true,timeout:2500})).stdout)
 if(!mac)return null
 const ip=await read()||boundIp
 if(!ip)return null
 for(let n=0;n<2;n++){
  try{
   const {stdout}=await exec('ping.exe',['-4','-n','1','-w','1300',ip],{windowsHide:true,timeout:3500})
   if(/TTL=\d+/i.test(stdout)&&await read()===ip)return ip
  }catch{}
 }
 return null
}
module.exports={locate,check}
if(require.main===module)check().then(ip=>{
 if(ip)console.log('CCTV-235 verificada en la LAN: '+ip)
 else {console.log('No se pudo confirmar la camara por IP y MAC.');process.exitCode=1}
}).catch(e=>{console.error(e.message);process.exitCode=2})
