'use strict'
const {isIPv4}=require('node:net')
function privateIp(ip) {
  return isIPv4(ip)&&/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip)
}
function config(env=process.env) {
  const value=(key,re)=> {
    const v=env[key]
    if(v&&!re.test(v))throw Error('Configuración inválida: '+key)
    return v||undefined
  }
  const macRe=/^(?:[0-9a-f]{2}:){5}[0-9a-f]{2}$/i
  const ip=env.STEREN_CAMERA_IP
  if(ip&&!privateIp(ip))throw Error('STEREN_CAMERA_IP debe ser una IPv4 privada.')
  return {
    adb:env.STEREN_ADB||'adb',
    ssid:value('STEREN_AP_SSID',/^[\w.-]{1,32}$/),
    bssid:value('STEREN_AP_BSSID',macRe)?.toLowerCase(),
    mac:value('STEREN_CAMERA_MAC',macRe)?.toLowerCase().replace(/:/g,'-'),
    boundIp:ip||undefined,
    bleSuffix:value('STEREN_BLE_SUFFIX',/^[a-f0-9]{4}$/i)
  }
}
module.exports={...config(),config,privateIp}
