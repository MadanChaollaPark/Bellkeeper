import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {readFileSync,writeFileSync,lstatSync,unlinkSync,renameSync,readdirSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {isId,directory,exclusive} from '../openclaw/plugin/guard.mjs'
import {sample} from './sample.mjs'
import {project,decode,types} from './model.mjs'
import {protectWork,verify} from './proof.mjs'
import {sha} from './boundary.mjs'

const lab=resolve(import.meta.dirname,'../.claw-lab')
const dir=()=>directory(join(directory(lab,true),'office'),true)
const folder=name=>directory(join(dir(),name),true)
const permitPath=key=>join(folder('grants'),sha(key)+'.json')
const packetPath=id=>join(folder('cases'),id+'.json')
const token=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x)
const random=n=>randomBytes(n).toString('hex')
const save=(file,x)=>writeFileSync(file,JSON.stringify(x)+'\n',{mode:0o600,flag:'wx',flush:true})
const ttl=1800000
function read(path,max=4*1024*1024){
  const st=lstatSync(path)
  assert.ok(st.isFile()&&st.nlink===1&&st.size<=max)
  return new TextDecoder('utf-8',{fatal:true}).decode(readFileSync(path))
}
export function source(kind){
  assert.ok(['sample','inbox'].includes(kind))
  const text=kind==='sample'?JSON.stringify(sample()):read(join(directory(join(directory(lab),'inbox')),'office.json'),2*1024*1024)
  const doc=decode(text)
  return {doc,fingerprint:sha(text),work:project(doc)}
}
export function authorize(kind,fingerprint){
  const x=source(kind)
  if(kind==='inbox')assert.equal(fingerprint,x.fingerprint)
  else assert.equal(fingerprint,undefined)
  const created=Date.now()
  const payload={nonce:random(16),created,kind,fingerprint:x.fingerprint,work:x.work}
  const permit=sha(JSON.stringify(payload)+'\n')
  save(permitPath(permit),payload)
  return {permit,expiresAt:new Date(created+ttl).toISOString()}
}
function consume(permit,cancel=false){
  assert.ok(token(permit))
  return exclusive(lab,permit.slice(0,16),()=>{
    const file=permitPath(permit),text=read(file)
    assert.equal(sha(text),permit)
    const x=JSON.parse(text)
    unlinkSync(file)
    if(cancel)return {cancelled:true}
    const age=Date.now()-x.created
    assert.ok(age>=0&&age<ttl)
    return x
  })
}
function store(state,first=false){
  const file=packetPath(state.id)
  if(first)save(file,state)
  else{
    const tmp=file+'.'+random(8)
    save(tmp,state)
    renameSync(tmp,file)
  }
}
function receipt(s){
  return sha(JSON.stringify([s.id,s.kind,s.fingerprint,s.nonce,s.capture])).slice(0,16)
}
function load(id){
  assert.ok(isId(id))
  const s=JSON.parse(read(packetPath(id)))
  assert.ok(s.id===id&&token(s.fingerprint)&&['inbox','sample'].includes(s.kind))
  assert.ok(['working','held','awaiting-review','rejected','acknowledged'].includes(s.phase))
  return s
}
export function openCase(id){
  const s=load(id)
  assert.ok(['awaiting-review','acknowledged'].includes(s.phase))
  const {doc,fingerprint,work}=source(s.kind)
  assert.equal(s.fingerprint,fingerprint)
  assert.equal(s.receipt,receipt(s))
  const checks=verify(work,s.capture,s.nonce)
  return {s,doc,checks}
}
const redacted=({id,phase})=>({id,phase,scope:'Drafts only. No external send or posting.'})
function execute(permit){
  const {nonce,kind,fingerprint,work}=consume(permit)
  const state={id:random(8),nonce,kind,fingerprint,phase:'working'}
  return exclusive(lab,state.id,()=>{
    store(state,true)
    try{
      // Refuse stale work before the first guest boot and again at release.
      const current=source(kind)
      assert.equal(current.fingerprint,fingerprint)
      assert.deepEqual(current.work,work)
      state.capture=protectWork(work,nonce)
      const checks=verify(work,state.capture,nonce)
      // A withdrawal or edit during execution stops release as well.
      assert.equal(source(kind).fingerprint,fingerprint)
      state.phase='awaiting-review'
      state.receipt=receipt(state)
      store(state)
      return {...redacted(state),...checks}
    }catch{
      delete state.capture
      delete state.receipt
      state.phase='held'
      store(state)
      return redacted(state)
    }
  })
}
function decide(action,id,code){
  return exclusive(lab,id,()=>{
    const s=load(id)
    if(action==='recover'){
      assert.equal(s.phase,'working')
      s.phase='held'
    }else{
      assert.equal(s.phase,'awaiting-review')
      assert.ok(isId(code)&&code===s.receipt)
      if(action==='reject')s.phase='rejected'
      else {
        assert.equal(action,'accept')
        try {openCase(id);s.phase='acknowledged'}
        catch{s.phase='held'}
      }
    }
    if(s.phase!=='acknowledged')delete s.receipt
    store(s)
    return redacted(s)
  })
}
function brief(id,local){
  const s=load(id)
  if(!local)assert.equal(s.kind,'sample')
  if(!['awaiting-review','acknowledged'].includes(s.phase))return redacted(s)
  const {checks}=openCase(id)
  const [welcome,services,books,outreach]=s.capture.proof.jobs.map(j=>j.worker.report)
  const summary={households:welcome.families.length,birthdays:welcome.birthdays.length,
    serviceHolds:services.assignments.filter(x=>x.reason).length,calendarClashes:services.conflicts.length,
    balances:[...books.memberships,...books.enrollments].filter(x=>x.balance!==0).length,
    drafts:outreach.candidates.length,suppressed:outreach.suppressed.length}
  return {...redacted(s),...checks,summary,...(local&&s.phase==='awaiting-review'?{receipt:s.receipt}:{})}
}

export function action(cmd,...args){
  const [a,b]=args
  if(cmd==='scan'&&!args.length){
    const {doc,fingerprint}=source('inbox')
    return {fingerprint,counts:Object.fromEntries(types.map(k=>[k,doc[k].length]))}
  }
  if(cmd==='queue'&&args.length===1)return authorize('inbox',a)
  if(cmd==='sample'&&!args.length)return authorize('sample')
  if(cmd==='dispatch'&&args.length===1)return execute(a)
  if(cmd==='cancel'&&args.length===1)return consume(a,true)
  if(cmd==='status'&&args.length===1)return brief(a,true)
  if(cmd==='brief'&&args.length===1)return brief(a,false)
  if(cmd==='list'&&!args.length){
    const rows=[]
    let damaged=0
    for(const name of readdirSync(folder('cases'))){
      if(!/^[a-f0-9]{16}\.json$/.test(name))continue
      try{rows.push(redacted(load(name.slice(0,-5))))}catch{damaged++}
    }
    return {cases:rows,damaged}
  }
  if(cmd==='prune'&&!args.length){
    let expired=0
    for(const name of readdirSync(folder('grants'))){
      if(!/^[a-f0-9]{64}\.json$/.test(name))continue
      try{
        const raw=read(join(folder('grants'),name))
        if(sha(sha(raw))+'.json'===name&&JSON.parse(raw).created+ttl<=Date.now()){consume(sha(raw),true);expired++}
      }catch{}
    }
    return {expired}
  }
  if(cmd==='recover'&&args.length===1||['accept','reject'].includes(cmd)&&args.length===2)return decide(cmd,a,b)
  throw Error('Unsupported action')
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const {action:cmd,args}=JSON.parse(readFileSync(0,'utf8'))
    console.log(JSON.stringify(action(cmd,...args)))
  }catch{
    console.log(JSON.stringify({error:'Office action stopped. Check the local inbox, permission, case status and installation.'}))
    process.exitCode=1
  }
}
