process.env.STEREN_AP_SSID='SmartLife-0001'
process.env.STEREN_AP_BSSID='02:00:00:00:00:01'
process.env.STEREN_CAMERA_MAC='02:00:00:00:00:01'
const assert=require('node:assert/strict')
const {evaluate,run,next}=require('./doctor.cjs')
const test=require('node:test')
for(const [grupo,code,output,estado] of [
 ['BLE',0,'Suscripcion BLE: Success\nTotal: 0 notificaciones, 0 bytes.','AVISO'],
 ['BLE',0,'Suscripcion BLE: Success\nTotal: 2 notificaciones, 18 bytes.','OK'],
 ['BLE',0,'GATT Success','ERROR'],
 ['BLE',4,'Enlace interrumpido','ERROR'],
 ['BLE',5,'','ERROR'],
 ['BLE','ENOENT','','ERROR'],
 ['ONVIF',0,'Sin respuesta','AVISO'],
 ['ONVIF',0,'Servicio de video anunciado: local','OK'],
 ['UDP',1,'UDP 7000 EADDRINUSE','AVISO'],
 ['UDP',1,'UDP 7000 EADDRINUSE\nUDP 6666 EADDRINUSE\nUDP 6667 EADDRINUSE','ERROR']
])test(grupo+' '+code+' '+output.slice(0,30),()=>assert.equal(evaluate(grupo,{code,output}).estado,estado))
test('Limite real de tiempo',async()=>assert.equal((await run(process.execPath,['-e','setTimeout(()=>{},5000)'],250)).code,'TIMEOUT'))
test('Sin ONVIF sugiere Ethernet',()=>assert.match(next([{grupo:'ONVIF',estado:'AVISO'}]),/Ethernet/))
test('ONVIF tiene prioridad',()=>assert.match(next([{grupo:'ONVIF',estado:'OK'}]),/info URL/))
test('El telefono USB no cuenta como camara',()=>assert.match(evaluate('UDP',{code:0,output:'Redmi USB excluido del conteo de camaras.'}).detalle,/telefono/))
const ap=require('./enlace.cjs')
const {tracker}=require('./monitor-ap.cjs')
const {state}=require('./vinculo.cjs')
const scan='02:00:00:00:00:01 2437 -71 2.3 SmartLife-0001 [ESS]'
const wifi='SSID: "SmartLife-0001", BSSID: 02:00:00:00:00:01, IP: /192.168.1.2, Frequency: 2437'
test('AP identificado por nombre y MAC',()=>assert.equal(ap.parseStatus(wifi).target,true))
test('MAC diferente',()=>assert.equal(ap.parseStatus(wifi.replace('02:00:00:00:00:01','02:00:00:00:00:02')).target,false))
test('Anuncio reciente',()=>assert.ok(ap.fresh(scan)))
test('Descarta red de nombre parecido',()=>assert.ok(!ap.fresh(scan.replace('0001','0001X'))))
test('Descarta cache antigua',()=>assert.ok(!ap.fresh(scan.replace('2.3','170'))))
test('Descarta AP con seguridad diferente',()=>assert.ok(!ap.fresh(scan.replace('[ESS]','[WPA2][ESS]'))))
test('No elimina perfiles diferentes',()=>assert.throws(()=>ap.restore({},'7',{profile:()=>'8'}),/perfil cambio/))
test('Retorno desde 5 GHz',()=>{
 let id='7',name='casa5'
 ap.restore({name:'casa'},id,{status:()=>({name,ip:'192.168.1.5'}),profile:()=>id,forget:n=>{assert.equal(n,'7');id=undefined},reselect:n=>{name=n},wait:()=>{}})
 assert.equal(name,'casa')
})
test('No toca filas ambiguas',()=>{
 const item='<node package="com.android.settings" class="android.widget.TextView" text="casa" bounds="[2,4][20,80]"/>'
 assert.deepEqual(ap.center(item,'casa'),[11,42])
 assert.equal(ap.center(item+item,'casa'),null)
})
test('No confunde salto AP con vinculacion',()=>{
 const t=tracker(),home={name:'casa',ip:'192.168.1.5',frequency:2417}
 t.update(home);t.update(ap.parseStatus(wifi));t.update(home)
 assert.match(t.report('FALLO'),/Falta confirmacion/)
})
test('Sin IP no hay enlace confirmado',()=>assert.equal(tracker().update({name:ap.ssid,target:true}),'SIN_IP'))
test('Un error en otra app no cuenta',()=>assert.equal(state('<node package="otro" text="Fallo al añadir"/>'),'SIN_CONFIRMAR'))
test('Detecta la guia AP',()=>assert.equal(state('<node package="com.steren.home" text="Modo AP"/>'),'GUIA_AP'))
test('La cuenta regresiva tiene prioridad sobre el nombre de la camara',()=>assert.equal(state('<node package="com.steren.home" text="CCTV-235 Agregar ahora (10S)"/>'),'ALTA_AUTOMATICA'))
test('Alerta de Bluetooth',()=>assert.equal(state('<node package="com.steren.home" text="Active el Bluetooth"/>'),'AVISO_BLUETOOTH'))
test('Formulario identificado aun en modo AP',()=>assert.equal(state('<node package="com.steren.home" text="Modo AP Seleccionar Wi-Fi"/>'),'FORMULARIO_WIFI'))
test('Conserva causa de fallo',()=>{const t=tracker();t.screen('ALTA_AUTOMATICA');t.screen('FALLO');assert.match(t.report('FALLO'),/cuenta regresiva/)})
test('Sin DHCP no confirma AP',()=>assert.equal(tracker().update({name:ap.ssid,ip:'0.0.0.0',target:true}),'SIN_IP'))
test('No inventa red de retorno al empezar en AP',()=>{const t=tracker();t.update(ap.parseStatus(wifi));t.update({name:'otra',ip:'192.168.1.2',frequency:2412});assert.doesNotMatch(t.report('FALLO'),/y el regreso/)})
test('Pantalla AP real: proceso de alta',()=>assert.equal(state('<node package="com.steren.home" text="Añadiendo dispositivo..."/>'),'EN_PROCESO'))
test('Reparacion de CCTV-235 con confirmacion de Steren',()=>{
 const xml='<node package="com.steren.home" text="CCTV-235"/><node package="com.steren.home" text="Se agregó con éxito"/>'
 const t=tracker(),casa={name:'casa',ip:'192.168.1.101',frequency:2417}
 t.update(casa);t.screen('CAMBIO_A_SMARTLIFE');t.update(ap.parseStatus(wifi));t.update(casa)
 assert.equal(state(xml),'VINCULADA')
 assert.match(t.report(state(xml)),/confirmo la vinculacion/)
})
test('Exito sin identificar la camara no cuenta',()=>assert.notEqual(state('<node package="com.steren.home" text="Se agregó con éxito"/>'),'VINCULADA'))
const lan=require('./lan.cjs')
test('Confirma solo la MAC conocida',()=>assert.equal(lan.locate('  192.168.1.101 aa-aa-aa-aa-aa-aa\n 192.168.1.100 02-00-00-00-00-01 dinamico'),'192.168.1.100'))
test('Dos IP en cache no confirman identidad',()=>assert.equal(lan.locate('192.168.1.3 02-00-00-00-00-01\n192.168.1.5 02-00-00-00-00-01'),null))
test('Equipo en LAN no requiere repetir AP',()=>assert.match(next([{grupo:'Camara',estado:'OK'}]),/No repitas/))
