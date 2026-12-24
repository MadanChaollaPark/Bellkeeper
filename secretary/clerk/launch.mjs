// Reuse the trusted offline lab with a fresh CLI, inbox, VM and plugin per plan.
// Only the temporary copy is adapted. No existing OpenClaw profile is used.
import {existsSync,readFileSync,writeFileSync,copyFileSync,rmSync,unlinkSync,lstatSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {perform} from './tasks.mjs'
const request=readFileSync(0)
assert.ok(request.length<=16000)
const {job,nonce}=JSON.parse(request)
assert.match(nonce,/^[a-f0-9]{32}$/)
const expected=perform('clerk',job)
const {workspace,root,scratch}=await import(pathToFileURL(join(process.cwd(),'live/workspace.mjs')))
const work=workspace()
const file=p=>join(work,p)
const replace=(path,from,to)=>{
  const text=readFileSync(file(path),'utf8')
  assert.equal(text.split(from).length,2)
  writeFileSync(file(path),text.replace(from,to))
}
try{
  for(const name of ['proof','guest','boundary','control','worker']){
    const path='office/'+name+'.mjs'
    copyFileSync(join(root,path),file(path))
  }
  replace('office/boundary.mjs',"roles=['welcome','services','books','outreach']","roles=['clerk']")
  replace('openclaw/judge.mjs',"['office', 'start'","['clerk', 'office', 'start'")
  copyFileSync(join(import.meta.dirname,'tasks.mjs'),file('office/tasks.mjs'))
  copyFileSync(join(import.meta.dirname,'jobs.mjs'),file('openclaw/jobs.mjs'))
  copyFileSync(join(import.meta.dirname,'plugin.mjs'),file('openclaw/plugin/index.mjs'))
  const manifest=file('openclaw/plugin/openclaw.plugin.json')
  const {id,name,configSchema,cliCommands}=JSON.parse(readFileSync(manifest))
  writeFileSync(manifest,JSON.stringify({id,name,configSchema,cliCommands}))
  writeFileSync(file('clerk.json'),JSON.stringify({job,nonce}),{flag:'wx'})
  const r=spawnSync(process.execPath,['openclaw/judge.mjs','--offline','clerk'],{
    cwd:work,encoding:'utf8',windowsHide:true,timeout:240000,maxBuffer:65536
  })
  if(r.error||r.status!==0){
    if(process.env.BK_CLERK_TEST==='1'){
      console.error(r.error,r.stderr.slice(-2000),r.stdout.slice(-500))
      if(existsSync(file('.lab/last-serial.log')))console.error(readFileSync(file('.lab/last-serial.log'),'utf8').slice(-1300))
    }
    throw Error('Protected planning unavailable')
  }
  const result=JSON.parse(r.stdout)
  assert.equal(result.nonce,nonce)
  assert.deepEqual(result.plan,expected)
  assert.equal(result.version,'2026.12.13')
  assert.equal(result.uid,1000)
  assert.deepEqual(result.probes.map(x=>x.code),['EACCES','EACCES','EACCES'])
  console.log(JSON.stringify(result))
} finally {
  assert.equal(dirname(work),scratch)
  assert.ok(lstatSync(work).isDirectory())
  for(const path of ['.claw-lab/node_modules','.lab/qemu']){
    assert.ok(lstatSync(file(path)).isSymbolicLink())
    unlinkSync(file(path))
  }
  rmSync(work,{recursive:true,force:true,maxRetries:3})
}
