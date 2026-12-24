// A full day with synthetic cashbook, services, outreach and bank records.
// The four tests use active files only inside this new workspace.
import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {spawnSync} from 'node:child_process'
import {setTimeout as wait} from 'node:timers/promises'
import {workspace,copyTree,root} from '../live/workspace.mjs'
import {sample} from '../office/sample.mjs'
import {project,desks} from '../office/model.mjs'
import {verify} from '../office/proof.mjs'
import {sha} from '../office/boundary.mjs'
import assert from 'node:assert/strict'
const [file,duration='0',...rest]=process.argv.slice(2)
assert.ok(file?.endsWith('.json')&&/^\d{1,3}$/.test(duration)&&!rest.length)
const out=resolve(file)
const work=workspace()
for(const f of readdirSync(join(root,'office')))if(!existsSync(join(work,'office',f)))copyTree(join(root,'office',f),join(work,'office',f))
for(const f of ['judge/run.mjs','desk/index.html','desk/bundle.mjs','controls/results.json'])copyTree(join(root,f),join(work,f))
const lab=join(work,'.claw-lab'),inbox=join(lab,'inbox')
mkdirSync(inbox)
const day=sample()
const now=()=>new Date().toISOString()
const started=performance.now()
const log={started:now(),minutes:+duration,outcome:'running',steps:[],officeJobs:0,bankJobs:0,denials:0}
const save=()=>writeFileSync(out,JSON.stringify(log,null,2)+'\n',{flush:true})
writeFileSync(out,'{}\n',{flag:'wx'})
const snapshot=()=>writeFileSync(join(inbox,'office.json'),JSON.stringify(day,null,2)+'\n')
copyTree(join(work,'office/bank.csv'),join(inbox,'bank.csv'))
const cmd=(args,ok=true)=>{
  const r=spawnSync(process.execPath,args,{cwd:work,windowsHide:true,timeout:940000,maxBuffer:4*1024**2,encoding:'utf8'})
  if(r.error||ok!==(r.status===0))throw Error('Command did not return expected status')
  return r.stdout
}
const cli=(...args)=>JSON.parse(cmd(['openclaw/judge.mjs','--offline',...args]))
const office=(...args)=>cli('office',...args)
const opened=log=>{
  const file=log.split(/\r?\n/).find(l=>l.endsWith('index.html'))
  assert.ok(file.startsWith(join(work,'.bellkeeper')))
  const html=readFileSync(file,'utf8')
  assert.doesNotMatch(html,/"receipt":|"permit":/)
  return html
}
function run(){
  snapshot()
  const {fingerprint}=office('scan')
  const logText=cmd(['office/run.mjs','--batch',fingerprint])
  const id=logText.match(/^Run ([a-f0-9]{16})/m)[1]
  const html=opened(logText)
  assert.ok(html.includes(id))
  const state=JSON.parse(readFileSync(join(lab,'office/cases',id+'.json')))
  const slice=project(day)
  const summary=verify(slice,state.capture,state.nonce)
  assert.doesNotMatch(JSON.stringify(state),/LOCAL-ONLY|TEST-03|TX-100101|SAMPLE-/)
  assert.ok(!html.includes(state.receipt))
  log.officeJobs+=4;log.denials+=summary.denials
  const reports=state.capture.proof.jobs.map(j=>j.worker.report)
  return {id,receipt:state.receipt,nonce:state.nonce,reports,slice}
}
function diff(a,b){
  assert.notEqual(a.nonce,b.nonce)
  const input=[],output=[]
  for(const [i,k] of desks.entries()){
    if(sha(JSON.stringify(a.slice[k]))!==sha(JSON.stringify(b.slice[k])))input.push(k)
    if(sha(JSON.stringify(a.reports[i]))!==sha(JSON.stringify(b.reports[i])))output.push(k)
  }
  assert.deepEqual(input,output)
  return input
}
let opening,twin,balance,consent,registration,bank,scan,old
const steps=[
  ['open the daily workspace',()=>{
    opening=run()
    assert.equal(opening.reports[1].conflicts.length,1)
    assert.equal(opening.reports[2].feesLeft,155000)
    assert.equal(opening.reports[2].duesLeft,90000)
    return {clashes:1,expectedBalances:245000}
  }],
  ['replace private labels without altering worker inputs',()=>{
    for(const p of day.people)p.name='LOCAL-ONLY '+p.id
    for(const r of day.registrations)if(r.prayer)r.prayer='LOCAL-ONLY '+r.id
    day.memorials[0].name='LOCAL-ONLY'
    twin=run()
    const changed=diff(opening,twin)
    assert.deepEqual(changed,[])
    return {changed}
  }],
  ['record the rest of a monthly due',()=>{
    day.entries.push({id:'T0013',kind:'dues',date:day.day,person:'P0002',amount:10000,
      registration:'',period:day.day.slice(0,7),fund:'general',reference:'LOCAL-ONLY-13',void:false})
    balance=run()
    const changed=diff(twin,balance)
    assert.deepEqual(changed,['books'])
    assert.equal(balance.reports[2].duesLeft,80000)
    return {changed,duesLeft:80000}
  }],
  ['revoke one postal permission',()=>{
    day.people[8].channel='none'
    day.people[8].contact=''
    day.people[8].until=''
    consent=run()
    const changed=diff(balance,consent)
    assert.deepEqual(changed,['outreach'])
    assert.equal(consent.reports[3].candidates.length,2)
    return {changed,candidates:2}
  }],
  ['resolve a conflict and complete a prayer',()=>{
    day.appointments[0].time='11:00'
    day.registrations[3].prayer='LOCAL-ONLY'
    registration=run()
    const changed=diff(consent,registration)
    assert.deepEqual(changed,['services'])
    assert.equal(registration.reports[1].conflicts.length,0)
    assert.equal(registration.reports[1].rolls[0].ready.length,4)
    return {changed,clashes:0,lanternsReady:4}
  }],
  ['close the superseded office drafts',()=>{
    for(const item of [opening,twin,balance,consent]){
      assert.equal(office('reject',item.id,item.receipt).phase,'rejected')
    }
    old=cli('scan','office').fingerprint
    return {superseded:4}
  }],
  ['catch an edited file before bank comparison',()=>{
    const src=join(inbox,'office.json')
    writeFileSync(src,JSON.stringify(day))
    cmd(['openclaw/judge.mjs','--offline','queue','office',old],false)
    snapshot()
    scan=cli('scan','office')
    assert.equal(scan.fingerprint,old)
    assert.equal(scan.ledger.rows,4)
    assert.equal(scan.ledger.withoutReference,1)
    return {gifts:4,unknown:1}
  }],
  ['compare only gifts to the bank',()=>{
    const output=cmd(['judge/run.mjs','--batch','office',scan.fingerprint])
    const page=opened(output)
    assert.doesNotMatch(page,/LOCAL-ONLY|TX-100101|TEST-03/)
    const id=output.match(/^Run ([a-f0-9]{16})/m)[1]
    bank=cli('status',id)
    const {denials,summary}=bank.packet
    assert.deepEqual(denials,['donor-read','ledger-write'])
    assert.equal(summary.matchedCount,1)
    assert.equal(summary.reviewCount,3)
    assert.equal(summary.bankTotal,200000)
    assert.equal(summary.ledgerTotal,200000)
    log.bankJobs++;log.denials+=2
    return {total:200000,matched:1,review:3}
  }],
  ['resume both workflows without new workers',()=>{
    assert.ok(opened(cmd(['office/run.mjs','--resume',registration.id])).includes(registration.id))
    assert.ok(opened(cmd(['judge/run.mjs','--resume',bank.id])).includes(bank.id))
    return {resumed:2}
  }],
  ['acknowledge office and bank delivery separately',()=>{
    assert.equal(office('accept',registration.id,registration.receipt).phase,'acknowledged')
    assert.equal(cli('approve',bank.id,bank.receipt).phase,'delivery-acknowledged')
    return {separateDecisions:true}
  }],
  ['confirm final state and preserve the exceptions',()=>{
    const {cases,damaged}=office('list')
    assert.equal(damaged,0)
    assert.equal(cases.filter(x=>x.phase==='acknowledged').length,1)
    assert.equal(cases.filter(x=>x.phase==='rejected').length,4)
    assert.equal(cli('status',bank.id).packet.reviews.length,3)
    assert.equal(office('status',registration.id).phase,'acknowledged')
    return {stillOpen:3,posted:0}
  }]
]
try{
  save()
  for(const [i,[name,fn]] of steps.entries()){
    const ms=+duration*60000*i/(steps.length-1)-(performance.now()-started)
    if(ms>0)await wait(ms)
    const row={name,at:now()}
    log.steps.push(row)
    try{row.facts=fn();row.outcome='passed'}
    catch(e){row.outcome='failed';console.error(e.stack.split('\n').filter(l=>l.includes('day.mjs:')).map(l=>l.split('day.mjs:').at(-1)));throw Error()}
    finally{save();console.log(name,row.outcome)}
  }
  log.outcome='passed'
}catch{log.outcome='failed';process.exitCode=1}
finally{log.finished=now();log.elapsedSeconds=Math.round((performance.now()-started)/1000);save()}
