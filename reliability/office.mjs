// Use only private working copies. The release, source fixtures and operator inbox are never edited.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,mkdirSync,readdirSync,existsSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {spawnSync,spawn} from 'node:child_process'
import {setTimeout as wait} from 'node:timers/promises'
import {workspace,copyTree,root} from '../live/workspace.mjs'
import {sample} from '../office/sample.mjs'
import {project} from '../office/model.mjs'
import {verify} from '../office/proof.mjs'
const [dest,minutes='0',...rest]=process.argv.slice(2)
assert.ok(/\.json$/.test(dest)&&/^\d{1,3}$/.test(minutes)&&!rest.length)
const out=resolve(dest)
assert.ok(!existsSync(out))
const cwd=workspace()
for(const f of readdirSync(join(root,'office')))if(!existsSync(join(cwd,'office',f)))copyTree(join(root,'office',f),join(cwd,'office',f))
const lab=join(cwd,'.claw-lab')
mkdirSync(join(lab,'inbox'))
const input=join(lab,'inbox','office.json')
const now=()=>new Date().toISOString()
const start=performance.now()
const log={started:now(),minutes:+minutes,outcome:'running',boots:0,workers:0,denials:0,steps:[]}
const save=()=>writeFileSync(out,JSON.stringify(log,null,2)+'\n',{flush:true})
const doc=sample()
const sync=()=>writeFileSync(input,JSON.stringify(doc))
function cli(...args){
  const r=spawnSync(process.execPath,['openclaw/judge.mjs','--offline','office',...args],
    {cwd,encoding:'utf8',timeout:720000,windowsHide:true})
  if(!r.stdout.trim())return {failed:true,status:r.status}
  return JSON.parse(r.stdout)
}
const check=x=>{if(!x)throw Error('Unexpected result')}
const packet=id=>join(lab,'office/cases',id+'.json')
const seen=new Set()
function confirm(run,data){
  check(run.phase==='awaiting-review'&&run.workers===4&&run.denials===24)
  check(!run.receipt&&!JSON.stringify(run).includes('LOCAL-ONLY'))
  const {capture,nonce}=JSON.parse(readFileSync(packet(run.id)))
  const counts=verify(project(data),capture,nonce)
  check(!seen.has(nonce)&&!JSON.stringify(capture).includes('LOCAL-ONLY'))
  seen.add(nonce)
  log.boots++
  log.workers+=counts.workers
  log.denials+=counts.denials
  return capture.proof.jobs.map(j=>j.worker.report)
}
function claim(permit){
  return new Promise((done,reject)=>{
    const p=spawn(process.execPath,['office/session.mjs'],{cwd,windowsHide:true,stdio:['pipe','pipe','ignore']})
    p.on('error',reject)
    let raw=''
    p.stdout.on('data',b=>raw+=b)
    p.on('close',code=>done(code===0?JSON.parse(raw):null))
    p.stdin.end(JSON.stringify({action:'dispatch',args:[permit]}))
  })
}
const scan=()=>cli('scan').fingerprint
let first,base,stale,fingerprint,inbox,altered,last,initialCount
const steps=[
  ['open four desks through OpenClaw',()=>{
    first=cli('demo')
    base=confirm(first,doc)
    check(first.reuseBlocked&&first.summary.calendarClashes===1)
    return {singleUse:true}
  }],
  ['prepare a synthetic office import',()=>{
    doc.people[0].name='LOCAL-ONLY'
    doc.registrations[0].prayer='LOCAL-ONLY'
    sync()
    fingerprint=scan()
    stale=cli('queue',fingerprint)
    check(stale.permit)
    return {authorized:true}
  }],
  ['expire a permission before use',async()=>{
    const expired=Date.now()>=Date.parse(stale.expiresAt)
    if(!expired)check(cli('cancel',stale.permit).cancelled)
    check(!await claim(stale.permit))
    check(cli('list').cases.length===1)
    return {expired}
  }],
  ['reject a changed import',()=>{
    doc.people[1].contact='LOCAL-ONLY'
    sync()
    check(cli('queue',fingerprint).failed)
    // Preserve this checkpoint as a stale-source test only.
    check(cli('list').cases.length===1)
    return {changedSourceBlocked:true}
  }],
  ['race two claims for one new permission',async()=>{
    // A grant issued at the previous checkpoint would expire on a long shift.
    const grant=cli('queue',scan())
    check(grant.permit&&Date.now()<Date.parse(grant.expiresAt))
    const results=await Promise.all([claim(grant.permit),claim(grant.permit)])
    check(results.filter(Boolean).length===1)
    inbox=results.find(Boolean)
    const reports=confirm(inbox,doc)
    assert.deepEqual(reports,base)
    check(!inbox.summary)
    return {oneClaim:true,privateTextChangedReportsEqual:true}
  }],
  ['resume the pending case',()=>{
    const state=cli('status',inbox.id)
    initialCount=state.summary.drafts
    check(state.receipt&&initialCount===3)
    inbox=state
    return {candidates:initialCount}
  }],
  ['withdraw consent and refuse stale handoff',()=>{
    doc.people[0].channel='none'
    doc.people[0].until=''
    doc.people[1].channel='none'
    doc.people[1].until=''
    sync()
    check(cli('status',inbox.id).failed)
    check(cli('accept',inbox.id,inbox.receipt).phase==='held')
    return {staleDecisionHeld:true}
  }],
  ['replace one notice and keep the other desks unchanged',()=>{
    altered=cli('compare',scan())
    const values=confirm(altered,doc)
    assert.deepEqual(values.slice(0,3),base.slice(0,3))
    check(values[3].candidates.length===initialCount-1)
    return {unaffectedDesks:3,removed:1}
  }],
  ['change a witness and detect it',()=>{
    const state=cli('status',altered.id)
    const p=packet(altered.id)
    const s=JSON.parse(readFileSync(p))
    s.capture.proof.jobs[1].worker.probes.ledger.code='ALLOW'
    writeFileSync(p,JSON.stringify(s))
    check(cli('accept',altered.id,state.receipt).phase==='held')
    return {alteredWitnessHeld:true}
  }],
  ['start a second day',()=>{
    doc.day='2026-12-24'
    sync()
    last=cli('compare',scan())
    const values=confirm(last,doc)
    check(values[3].candidates.length===1)
    return {oneMoreExpired:true}
  }],
  ['decline the original',()=>{
    const state=cli('status',first.id)
    check(cli('reject',first.id,state.receipt).phase==='rejected')
    check(cli('accept',first.id,state.receipt).failed)
    return {repeatRejected:true}
  }],
  ['acknowledge only the updated report',()=>{
    const state=cli('status',last.id)
    check(cli('accept',last.id,state.receipt).phase==='acknowledged')
    check(cli('reject',last.id,state.receipt).failed)
    return {deliveryOnly:true}
  }],
  ['account for every permission and ticket',()=>{
    const {cases,damaged}=cli('list')
    assert.deepEqual(cases.map(s=>s.phase).sort(),['acknowledged','held','held','rejected'])
    check(damaged===0&&readdirSync(join(lab,'office/grants')).length===0)
    return {open:0,grants:0}
  }]
]
// Allow both the expiry test and the wait before the race to cross the TTL.
// For a short rehearsal stick to the requested window and cancel if necessary.
function offset(i){
  const total=Number(minutes)*60000,intervals=steps.length-1
  const long=total>=180*60000?Math.max(35*60000,total/intervals):total/intervals
  const regular=(total-2*long)/(intervals-2)
  const count=Number(i>=2)+Number(i>=4)
  return (i-count)*regular+count*long
}
try{
  save()
  for(const [i,[name,fn]] of steps.entries()){
    const ms=offset(i)-(performance.now()-start)
    if(ms>0)await wait(ms)
    const row={name,at:now()}
    log.steps.push(row)
    try{row.facts=await fn();row.outcome='passed'}
    catch{row.outcome='failed';throw Error()}
    finally{save();console.log(name,row.outcome)}
  }
  log.outcome='passed'
}catch{log.outcome='failed';process.exitCode=1}
finally{log.finished=now();log.elapsedSeconds=Math.round((performance.now()-start)/1000);save()}
