import assert from 'node:assert/strict'
import { closeSync,copyFileSync,fsyncSync,ftruncateSync,mkdirSync,openSync,readFileSync,readdirSync,writeFileSync,writeSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { setTimeout as wait } from 'node:timers/promises'
import { workspace,copyTree,root } from '../live/workspace.mjs'

const [out,duration='0',...extra]=process.argv.slice(2)
assert.ok(out?.endsWith('.json') && !extra.length && /^\d{1,3}$/.test(duration))
const fd=openSync(out,'wx',0o600)
const cwd=workspace()
for(const f of ['judge/run.mjs','desk/index.html','desk/bundle.mjs','controls/results.json'])copyTree(join(root,f),join(cwd,f))
const privateRoot=join(cwd,'.claw-lab')
const inbox=join(privateRoot,'inbox')
mkdirSync(inbox)
const tools={}
const {default:plugin}=await import(pathToFileURL(join(cwd,'openclaw/plugin/index.mjs')))
plugin.register({registerCli(){},registerCommand(){},registerTool(t){tools[t.name]=t}})
const now=()=>new Date().toISOString()
const clock=performance.now()
const log={start:now(),minutes:Number(duration),outcome:'running',calls:0,boots:0,denials:0,steps:[]}
function save(){
  const data=Buffer.from(JSON.stringify(log,null,2)+'\n')
  for(let pos=0;pos<data.length;) pos+=writeSync(fd,data,pos,data.length-pos,pos)
  ftruncateSync(fd,data.length);fsyncSync(fd)
}
function invoke(args,exit=0){
  const c=spawnSync(process.execPath,args,{cwd,encoding:'utf8',windowsHide:true,timeout:1000000})
  log.calls++
  assert.equal(c.status,exit)
  return exit?c.stderr:c.stdout
}
function cli(...args){return JSON.parse(invoke(['openclaw/judge.mjs','--offline',...args]))}
const refuse=(...args)=>invoke(['openclaw/judge.mjs','--offline',...args],1)
async function tool(params){
  log.calls++
  const reply=await tools.bellkeeper_dispatch.execute('test',params)
  assert.doesNotMatch(JSON.stringify(reply),/B00|L00|SLIP-|TX-|receipt|amount|quarantined|[a-f0-9]{64}|1000000|canary/)
  return reply
}
function proof(id){
  const state=cli('status',id)
  assert.equal(state.mode,'openshell')
  assert.equal(state.phase,'awaiting-review')
  assert.deepEqual(state.packet.denials,['donor-read','ledger-write'])
  const p=JSON.parse(readFileSync(join(privateRoot,'runs',id,'evidence.json'))).proof
  assert.equal(p.ledgerBefore,p.ledgerAfter)
  assert.equal(p.control.uid,p.worker.uid)
  for(const key of ['read','write']){
    assert.equal(p.control[key].id,p.worker[key].id)
    assert.equal(p.worker[key].code,'EACCES')
    log.denials++
  }
  log.boots++
  return state
}
let stale,grid,child,demo
const steps=[
  ['issue a short-lived grant',async()=>{
    stale=cli('queue','demo')
    assert.match(stale.permit,/^[a-f0-9]{64}$/)
    return {issued:true}
  }],
  ['refuse an expired or cancelled grant',async()=>{
    const elapsed=Date.now()>=Date.parse(stale.expiresAt)
    if(!elapsed)assert.equal(cli('cancel',stale.permit).cancelled,true)
    assert.ok((await tool({permit:stale.permit})).isError)
    assert.equal(cli('list','all').items.length,0)
    return {expired:elapsed,withdrawn:!elapsed,noWorker:true}
  }],
  ['reject mismatched sources',async()=>{
    for(const [a,b] of [['fixtures/bank.csv','bank.csv'],['adapter/example.tsv','ledger.tsv'],['adapter/crosswalk.tsv','crosswalk.tsv']])copyFileSync(join(cwd,a),join(inbox,b))
    const scan=cli('scan','grid-linked')
    const path=join(inbox,'bank.csv')
    const prev=readFileSync(path)
    writeFileSync(path,prev.toString('utf8').replace('TX-100001','TX-200001'))
    assert.match(refuse('queue','grid-linked',scan.fingerprint),/changed since scan/)
    writeFileSync(path,prev)
    assert.equal(cli('scan','grid').ledger.withoutReference,12)
    return {changedInputBlocked:true,withoutCrosswalk:12}
  }],
  ['race two dispatches against the same grant',async()=>{
    const {fingerprint}=cli('scan','grid-linked')
    const {permit}=cli('queue','grid-linked',fingerprint)
    writeFileSync(join(inbox,'bank.csv'),'canary-after-queue')
    assert.ok((await tool({permit,mode:'local'})).isError)
    const replies=await Promise.all([tool({permit}),tool({permit})])
    assert.equal(replies.filter(r=>r.isError).length,1)
    grid=proof(replies.find(r=>!r.isError).details.id)
    assert.equal(grid.source,'inbox')
    assert.equal(grid.packet.summary.matchedAmount,700000)
    assert.equal(readdirSync(join(privateRoot,'tickets')).length,1)
    return {workers:1,changedInboxIgnored:true}
  }],
  ['keep a private batch out of chat',async()=>{
    for(const name of ['bellkeeper_brief','bellkeeper_status','bellkeeper_reviews']){
      const reply=await tools[name].execute('test',{id:grid.id})
      assert.ok(reply.details.error)
      assert.doesNotMatch(JSON.stringify(reply),/TX-|700000|1000000|B009|ledgerTotal/)
    }
    const b=cli('brief',grid.id,'ko')
    assert.equal(b.bankOver,100000);assert.equal(b.ledgerOver,100000);assert.equal(b.net,0)
    assert.equal(b.eligible,1)
    return {redactedTools:3,localLanguage:'ko'}
  }],
  ['reopen a protected ticket from its ID',async()=>{
    const out=invoke(['judge/run.mjs','--resume',grid.id])
    const page=readFileSync(out.split(/\r?\n/).find(s=>s.endsWith('index.html')),'utf8')
    assert.ok(page.includes(grid.id)&&page.includes('"resumed":true'))
    assert.ok(!page.includes(grid.receipt)&&!page.includes('TX-100001'))
    assert.equal(readdirSync(join(privateRoot,'tickets')).length,1)
    return {reopened:true,newBoots:0}
  }],
  ['supply independent slips',async()=>{
    const form=cli('request',grid.id,'E004')
    const receipts=join(privateRoot,'receipts')
    mkdirSync(receipts)
    const {bank,ledger}=JSON.parse(readFileSync(join(root,'fixtures/receipts.json')))
    writeFileSync(join(receipts,grid.id+'-E004.json'),JSON.stringify({...form,bank,ledger}),{flag:'wx'})
    child=proof(cli('recheck',grid.id,'E004').id)
    assert.equal(child.input.bankCount+child.input.ledgerCount,4)
    return {recheckedRows:4}
  }],
  ['resume linked proofs and decide separately',async()=>{
    const out=invoke(['judge/run.mjs','--resume',child.id])
    const page=readFileSync(out.split(/\r?\n/).find(s=>s.endsWith('index.html')),'utf8')
    assert.ok(page.includes(grid.id)&&page.includes(child.id)&&!page.includes('SLIP-'))
    assert.equal(cli('approve',child.id,child.receipt).phase,'delivery-acknowledged')
    assert.deepEqual(cli('status',grid.id),grid)
    return {separateAcknowledgement:true}
  }],
  ['run an operator-authorized demo',async()=>{
    const {permit}=cli('queue','demo')
    const response=cli('dispatch',permit)
    assert.ok(!response.receipt&&response.mode==='openshell')
    demo=proof(response.id)
    assert.equal(demo.packet.reportHash,grid.packet.reportHash)
    assert.ok((await tool({permit})).isError)
    return {sameReport:true,repeatDenied:true}
  }],
  ['compare the two language summaries',async()=>{
    const plan=async language=>(await tools.bellkeeper_brief.execute('test',{id:demo.id,language})).details
    const en=await plan('en'),ko=await plan('ko')
    assert.notEqual(en.headline,ko.headline)
    assert.deepEqual(en.cases.map(c=>c.caseId),ko.cases.map(c=>c.caseId))
    assert.equal(en.zeroCases,1)
    assert.equal(en.eligible,1)
    return {sameQueue:true}
  }],
  ['close and account for every ticket',async()=>{
    assert.equal(cli('reject',demo.id,demo.receipt).phase,'rejected')
    assert.equal(cli('approve',grid.id,grid.receipt).phase,'delivery-acknowledged')
    assert.equal(cli('list','closed').items.length,3)
    assert.equal(cli('list').items.length,0)
    assert.equal(cli('prune').expired,0)
    return {closed:3,pending:0}
  }]
]
try {
  save()
  for(const [i,[name,fn]] of steps.entries()){
    const until=60000*log.minutes*i/(steps.length-1)-(performance.now()-clock)
    if(until>0)await wait(until)
    const s={name,at:now()}
    log.steps.push(s)
    try{s.facts=await fn();s.outcome='passed'}
    catch{s.outcome='failed';throw Error('Test failed')}
    finally{console.log(s.outcome,name);save()}
  }
  log.outcome='passed'
}catch{log.outcome='failed';process.exitCode=1}
finally{log.finished=now();log.elapsedSeconds=Math.round((performance.now()-clock)/1000);save();closeSync(fd)}
