import {decode,validate} from './model.mjs'

// Fixed-format local backup. The version selects the complete, fixed algorithm suite.
// The input file cannot choose the iteration count, suite, key size or target path.
const backupHeader=new TextEncoder().encode('Bellkeeper office\nv1\n')
const maxSnapshot=2*1024*1024
export const maxBackup=maxSnapshot+backupHeader.length+32+12+16
export function lockSupported(){
  return typeof globalThis.crypto?.subtle?.deriveKey==='function'
}
function joinBytes(...parts){
  const out=new Uint8Array(parts.reduce((length,x)=>length+x.length,0))
  let start=0
  for(const x of parts){out.set(x,start);start+=x.length}
  return out
}
async function officeKey(passphrase,salt,usage){
  if(!lockSupported()||typeof passphrase!=='string'||passphrase.length>256||[...passphrase.trim()].length<14||
      !passphrase.isWellFormed())throw Error('passphrase')
  const bytes=new TextEncoder().encode(passphrase)
  try{
    const key=await crypto.subtle.importKey('raw',bytes,'PBKDF2',false,['deriveKey'])
    return await crypto.subtle.deriveKey({name:'PBKDF2',salt,hash:'SHA-256',iterations:800000},
      key,{name:'AES-GCM',length:256},false,[usage])
  }finally{bytes.fill(0)}
}
export async function sealBackup(snapshot,passphrase){
  const salt=crypto.getRandomValues(new Uint8Array(32))
  const iv=crypto.getRandomValues(new Uint8Array(12))
  const key=await officeKey(passphrase,salt,'encrypt')
  const payload=new TextEncoder().encode(JSON.stringify(validate(snapshot)))
  try{
    if(payload.length>maxSnapshot)throw Error('size')
    const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:backupHeader,tagLength:128},key,payload)
    return joinBytes(backupHeader,salt,iv,new Uint8Array(encrypted))
  }finally{payload.fill(0)}
}
export async function openBackup(bytes,passphrase){
  const h=backupHeader.length
  if(!(bytes instanceof Uint8Array)||bytes.length>maxBackup||bytes.length<=h+60||
    !backupHeader.every((v,i)=>bytes[i]===v))throw Error('format')
  const salt=bytes.slice(h,h+32),iv=bytes.slice(h+32,h+44),payload=bytes.slice(h+44)
  const key=await officeKey(passphrase,salt,'decrypt')
  const body=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:backupHeader,tagLength:128},key,payload))
  try{return decode(new TextDecoder('utf-8',{fatal:true}).decode(body))}
  finally{body.fill(0)}
}
