'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {mkdtemp,writeFile,rm}=require('node:fs/promises')
const {tmpdir}=require('node:os')
const path=require('node:path')
const {createHash}=require('node:crypto')
const {fingerprint}=require('./integridad.cjs')
test('huella de archivo local exacta sin publicar ruta ni contenido',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'steren-test-'))
 try{
  const file=path.join(dir,'fixture.txt')
  await writeFile(file,'abc')
  const value=await fingerprint(file)
  assert.equal(value.digest,createHash('sha256').update('abc').digest('hex'))
  assert.equal(value.bytes,3)
  assert.ok(!JSON.stringify(value).includes(dir))
  await assert.rejects(fingerprint(dir),/archivo regular/)
 }finally{await rm(dir,{recursive:true,force:true})}
})
