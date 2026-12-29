'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {config}=require('./config.cjs')
const {endpoints}=require('./onvif.cjs')
test('sin configuración no hay objetivo predeterminado',()=>{
  const c=config({})
  for(const k of ['ssid','bssid','mac','boundIp','bleSuffix'])assert.equal(c[k],undefined)
})
test('normaliza MAC y conserva IP privada explícita',()=>{
  const c=config({STEREN_CAMERA_MAC:'02:00:00:00:00:0A',STEREN_CAMERA_IP:'192.168.1.100'})
  assert.equal(c.mac,'02-00-00-00-00-0a')
  assert.equal(c.boundIp,'192.168.1.100')
})
test('rechaza IP pública y MAC inválida',()=>{
  assert.throws(()=>config({STEREN_CAMERA_IP:'8.8.8.8'}))
  assert.throws(()=>config({STEREN_CAMERA_MAC:'invalid'}))
})
test('ONVIF limita anuncio a la IP privada del remitente y sin credenciales',()=>{
  const xml='<ProbeMatch><XAddrs>http://192.168.1.100/onvif http://192.168.1.101/onvif http://user:pass@192.168.1.100/onvif</XAddrs></ProbeMatch>'
  assert.deepEqual(endpoints(xml,'192.168.1.100'),['http://192.168.1.100/onvif'])
})
