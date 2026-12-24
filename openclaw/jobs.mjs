import { reviewPlan } from './plugin/plan.mjs'
import { randomBytes, hash } from 'node:crypto'
import { join,resolve } from 'node:path'
import { readFileSync, writeFileSync, unlinkSync, lstatSync, readdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { scan, ImportIssue } from './imports.mjs'
import { start, protectedSnapshot, verifiedTicket } from './plugin/workflow.mjs'
import { directory, exclusive, isId } from './plugin/guard.mjs'

const root=resolve(import.meta.dirname,'..')
const lab=join(root,'.claw-lab')
const inbox=join(lab,'inbox')
const jobs=join(lab,'permissions')
const sha=b=>hash('sha256',b)
const ttl=30*60*1000
const token=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)
const pathFor=permit=>join(jobs,sha(permit)+'.json')
const expect=(ok,message)=>{if(!ok)throw new ImportIssue(message)}
const unavailable='No available permission. It may have expired, been cancelled or already been used.'

export function queue(format, fingerprint) {
  directory(lab,true)
  directory(jobs,true)
  const demo=format==='demo'
  let input
  if(demo)expect(fingerprint===undefined,'Demo takes no fingerprint.')
  else{
    expect(token(fingerprint),'Scan the inbox and supply its full fingerprint.')
    const batch=scan(inbox,format)
    expect(batch.summary.fingerprint===fingerprint,'Files changed since scan. Check both inputs and scan again.')
    input=batch.input
  }
  const created=Date.now(),expires=created+ttl
  const payload=JSON.stringify({nonce:randomBytes(32).toString('hex'),created,expires,demo,input})
  const permit=sha(payload)
  writeFileSync(pathFor(permit),payload,{mode:0o600,flag:'wx',flush:true})
  return {permit,expiresAt:new Date(expires).toISOString(),scope:'One protected comparison. No approval or posting.'}
}

function consume(permit,run){
  expect(token(permit),unavailable)
  const file=pathFor(permit)
  try {
    directory(lab);directory(jobs)
    expect(lstatSync(file).isFile(),unavailable)
    return exclusive(lab,permit.slice(0,16),()=>{
      const stat=lstatSync(file)
      expect(stat.isFile()&&stat.nlink===1&&stat.size<=1024*1024,unavailable)
      if(!run){unlinkSync(file);return {cancelled:true}}
      const bytes=readFileSync(file)
      expect(sha(bytes)===permit,unavailable)
      const value=JSON.parse(bytes)
      const now=Date.now()
      // Consume before the worker starts. Even a failed dispatch cannot silently retry.
      unlinkSync(file)
      expect(value.expires-value.created===ttl && value.created<=now && now<value.expires,unavailable)
      return value
    })
  } catch {throw new ImportIssue(unavailable)}
}

export function dispatch(permit) {
  const job=consume(permit,true)
  const result=job.demo?start('openshell'):protectedSnapshot(job.input)
  const {id,phase,mode}=result
  if(!isId(id) || mode!=='openshell')throw Error()
  if(phase==='held')return {id,phase,mode,failedStep:result.failedStep}
  const {state}=verifiedTicket(id)
  return {id,phase,mode,blocked:state.packet.denials,scope:'Review locally. No delivery decision or ledger change.'}
}

// Prune expired, unused permissions only. Never touch a ticket or a run.
export function discardExpired(){
  if(!lstatSync(jobs,{throwIfNoEntry:false}))return {expired:0}
  directory(lab);directory(jobs)
  let expired=0
  for(const name of readdirSync(jobs)){
    if(!/^[a-f0-9]{64}\.json$/.test(name))continue
    const path=join(jobs,name)
    try{
      const s=lstatSync(path)
      if(!s.isFile()||s.nlink!==1||s.size>1024*1024)continue
      const data=readFileSync(path)
      const permit=sha(data)
      if(pathFor(permit)!==path||!(JSON.parse(data).expires<=Date.now()))continue
      consume(permit,false)
      expired++
    }catch{/* Another caller may already have consumed it. */}
  }
  return {expired}
}

function brief(id,lang='en',agent=false) {
  const {state}=verifiedTicket(id)
  expect(!agent||state.source==='fixtures','Only the original synthetic demo is available here.')
  expect(['en','ko'].includes(lang),'Choose en or ko.')
  const {cases,...totals}=reviewPlan(state.packet,lang)
  return {id,phase:state.phase,mode:state.mode,denials:state.packet.denials,...totals,
    cases:cases.slice(0,agent?5:25),remaining:Math.max(0,cases.length-(agent?5:25))}
}

export function localJob(action,args){
  if(['brief','sampleBrief'].includes(action)&&args.length===2)return brief(args[0],args[1],action==='sampleBrief')
  if(action==='dispatch'&&args.length===1)return dispatch(args[0])
  if(action==='cancel'&&args.length===1)return consume(args[0],false)
  if(action==='prune'&&!args.length)return discardExpired()
  if(action==='scan'&&args.length<=1){directory(lab);return scan(inbox,...args).summary}
  if(action==='queue'&&[1,2].includes(args.length))return queue(...args)
  throw Error()
}

// No file paths or raw errors are accepted from the extension or returned to it.
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const {action,args}=JSON.parse(readFileSync(0,'utf8'))
    console.log(JSON.stringify(localJob(action,args)))
  }catch(err){
    console.log(JSON.stringify({error:err instanceof ImportIssue?err.message:'Job unavailable. Check the private inbox, runtime and permissions.'}))
    process.exitCode=1
  }
}
