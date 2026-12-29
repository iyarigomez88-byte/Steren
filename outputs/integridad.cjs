'use strict'
const fs=require('node:fs')
const {stat}=require('node:fs/promises')
const {createHash}=require('node:crypto')
const {pipeline}=require('node:stream/promises')
const {Writable}=require('node:stream')
async function fingerprint(file){
  if(!file)throw Error('Indica un archivo local autorizado.')
  const before=await stat(file)
  if(!before.isFile())throw Error('Se requiere un archivo regular.')
  const hash=createHash('sha256')
  let bytes=0
  await pipeline(fs.createReadStream(file),new Writable({write(chunk,encoding,callback){
    hash.update(chunk);bytes+=chunk.length;callback()
  }}))
  const after=await stat(file)
  if(before.size!==bytes||before.size!==after.size||before.mtimeMs!==after.mtimeMs||before.ino!==after.ino||before.dev!==after.dev)throw Error('Archivo modificado durante la lectura; repite la operación.')
  return {schema:'steren.integrity.v1',algorithm:'sha256',digest:hash.digest('hex'),bytes,generatedAt:new Date().toISOString()}
}
if(require.main===module)fingerprint(process.argv[2]).then(r=>console.log(JSON.stringify(r,null,2))).catch(e=>{console.error(e.message);process.exitCode=1})
module.exports={fingerprint}
