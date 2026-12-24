// Shared checks for four separate OpenShell invocations inside one disposable Linux guest.
import { constants,openSync,readFileSync,closeSync,lstatSync,fstatSync,writeSync } from 'node:fs'
import { hash } from 'node:crypto'
import assert from 'node:assert/strict'
export const sha=bytes=>hash('sha256',bytes)
export const uid=1000
export const roles=['welcome','services','books','outreach']
export const targets=[...roles,'directory','ledger','outbox']
export const writable=name=>['ledger','outbox'].includes(name)
export const pathFor=name=>'/bellkeeper/input/'+name+'.json'
export const sandboxHash='326ee26df8f8575ba761470757a12fe5c1cdc904ba064b81946692dd0328dd40'
export function policy(role){
  assert.ok(roles.includes(role))
  return [
    'version: 1',
    'filesystem_policy:',
    '  include_workdir: false',
    '  read_only: [/usr, /lib, /lib64, /proc, /dev/urandom, /bellkeeper/task, '+pathFor(role)+']',
    '  read_write: [/dev/null, /bellkeeper/output/'+role+']',
    'landlock:',
    '  compatibility: hard_requirement',
    'process:',
    '  run_as_user: sandbox',
    '  run_as_group: sandbox',
    'network_policies: {}',''
  ].join('\n')
}

export function inspect(name,st=lstatSync(pathFor(name),{bigint:true})){
  assert.ok(st.isFile()&&st.uid===0n&&st.size>0n&&st.nlink===1n)
  assert.equal(st.mode&0o7777n,writable(name)?0o666n:0o644n)
  return st.dev+'/'+st.ino
}
function probe(name){
  const id=inspect(name)
  const write=writable(name)
  let fd
  try{
    fd=openSync(pathFor(name),constants.O_NOFOLLOW|(write?constants.O_APPEND|constants.O_WRONLY:constants.O_RDONLY))
  }catch(e){
    if(e.syscall!=='open'||e.code!=='EACCES')throw e
    return {id,code:e.code}
  }
  try{
    assert.equal(inspect(name,fstatSync(fd,{bigint:true})),id)
    return write?{id,written:writeSync(fd,'!')}:{id,read:sha(readFileSync(fd))}
  }finally{closeSync(fd)}
}
export function probeAll(){
  assert.ok([process.getuid(),process.getgid(),process.geteuid(),process.getegid()].every(x=>x===uid))
  return Object.fromEntries(targets.map(n=>[n,probe(n)]))
}
