const udp = require('node:dgram')
const {randomUUID} = require('node:crypto')
const {local} = require('./camara.cjs')

function endpoints(xml, ip) {
  if (!local(ip) || !xml.includes('ProbeMatch')) return []
  const urls = []
  for (const match of xml.matchAll(/<(?:[\w.-]+:)?XAddrs\b[^>]*>([^<]+)</g)) {
    for (const part of match[1].trim().split(/\s+/)) {
      try {
        const u = new URL(part)
        if (u.hostname === ip && ['http:', 'https:'].includes(u.protocol) &&
            !u.username && !u.password) urls.push(u.origin + u.pathname)
      } catch {}
    }
  }
  return urls
}

function buscar() {
  const sock = udp.createSocket('udp4')
  const vistos = new Set()
  const a = 'http://schemas.xmlsoap.org/ws/2004/08/addressing'
  const d = 'http://schemas.xmlsoap.org/ws/2005/04/discovery'
  const msg = Buffer.from(`<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope" xmlns:a="${a}" xmlns:d="${d}" xmlns:dn="http://www.onvif.org/ver10/network/wsdl">
<s:Header><a:MessageID>urn:uuid:${randomUUID()}</a:MessageID>
<a:To>urn:schemas-xmlsoap-org:ws:2005:04:discovery</a:To><a:Action>${d}/Probe</a:Action></s:Header>
<s:Body><d:Probe><d:Types>dn:NetworkVideoTransmitter</d:Types></d:Probe></s:Body></s:Envelope>`)
  sock.on('message', (buf, peer) => {
    for (const url of endpoints(buf.toString(), peer.address)) {
      if (!vistos.has(url)) console.log('Servicio de video anunciado:', url)
      vistos.add(url)
    }
  })
  sock.on('error', e => { console.error(e.message); process.exitCode = 1 })
  sock.bind(0, () => {
    sock.setMulticastTTL(1)
    console.log('Buscando camaras ONVIF en la red local durante 6 segundos...')
    const enviar = () => sock.send(msg, 3702, '239.255.255.250')
    enviar()
    setTimeout(enviar, 1400)
    setTimeout(() => {
      sock.close()
      if (!vistos.size) console.log('Sin respuesta ONVIF. Verifica la vinculacion, ONVIF y que ambos equipos compartan red local.')
    }, 6000)
  })
}
if (require.main === module) buscar()
module.exports = {endpoints}
