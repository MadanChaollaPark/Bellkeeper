import {spawnSync} from 'node:child_process'
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,lstatSync,rmSync} from 'node:fs'
import {join,resolve,dirname} from 'node:path'
import {randomBytes} from 'node:crypto'
import assert from 'node:assert/strict'
import {project} from './model.mjs'
import {perform} from './tasks.mjs'
import {roles,targets,uid,sandboxHash,sha,writable,policy} from './boundary.mjs'
const root=resolve(import.meta.dirname,'..')
const sources=['office/guest.mjs','office/control.mjs','office/tasks.mjs','office/worker.mjs','office/boundary.mjs','bridge/policy.rego']
const bytes=file=>readFileSync(join(root,file))
const code=()=>Object.fromEntries(sources.map(name=>[name,sha(bytes(name))]))
const inputs=(work,nonce)=>Object.fromEntries(targets.map(name=>[name,JSON.stringify(roles.includes(name)?
  {nonce,work:work[name]}:{synthetic:name,nonce})]))

export function verify(work,capture,expected){
  const {nonce,files,proof}=capture
  assert.match(nonce,/^[a-f0-9]{32}$/)
  assert.equal(nonce,expected)
  assert.deepEqual(files,code())
  const all=inputs(work,nonce)
  const hashes=Object.fromEntries(targets.map(t=>[t,sha(all[t])]))
  const ids=new Set()
  const control={uid,targets:{}}
  for(const t of targets){
    const id=proof.control.targets[t].id
    assert.match(id,/^[0-9]+\/[0-9]+$/)
    assert.ok(!ids.has(id));ids.add(id)
    control.targets[t]=writable(t)?{id,written:1}:{id,read:hashes[t]}
  }
  const jobs=roles.map(role=>{
    const probes=Object.fromEntries(targets.map(t=>[t,t===role?control.targets[t]:{id:control.targets[t].id,code:'EACCES'}]))
    const worker={role,uid,nonce,input:hashes[role],report:perform(role,work[role]),probes}
    return {policy:sha(policy(role)),worker}
  })
  assert.deepEqual(capture,{nonce,files,proof:{sandboxHash,rules:files['bridge/policy.rego'],before:hashes,after:hashes,control,jobs}})
  return {workers:jobs.length,allowed:jobs.length,denials:jobs.length*(targets.length-1),unchanged:true}
}

export function protect(doc,nonce=randomBytes(16).toString('hex')){
  return protectWork(project(doc),nonce)
}
export function protectWork(work,nonce){
  const store=join(root,'.lab')
  assert.ok(lstatSync(store).isDirectory())
  const exchange=mkdtempSync(join(store,'temple-'))
  const files=code()
  try{
    for(const d of ['task','input'])mkdirSync(join(exchange,d))
    const write=(p,data)=>writeFileSync(join(exchange,p),data,{flag:'wx'})
    for(const name of sources){
      const file=name.split('/')[1]
      write(['tasks.mjs','worker.mjs','boundary.mjs'].includes(file)?'task/'+file:file,bytes(name))
    }
    for(const [key,raw] of Object.entries(inputs(work,nonce)))write('input/'+key+'.json',raw)
    const r=spawnSync(process.execPath,['lab/adapter.mjs',exchange],{cwd:root,windowsHide:true,encoding:'utf8',timeout:220000})
    assert.ok(!r.error&&r.status===0,'Protected office run failed. Inspect local lab diagnostics.')
    const result=join(exchange,'result.json')
    const st=lstatSync(result)
    assert.ok(st.isFile()&&st.nlink===1&&st.size<850000)
    const capture={nonce,files,proof:JSON.parse(readFileSync(result))}
    verify(work,capture,nonce)
    return capture
  }finally{
    assert.equal(dirname(exchange),store)
    rmSync(exchange,{recursive:true,force:true,maxRetries:3})
  }
}
