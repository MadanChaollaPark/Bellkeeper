// Keep all synthetic state in a dedicated portable lab. No operator tickets.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { writeFileSync,readFileSync,openSync,closeSync,writeSync,ftruncateSync,fsyncSync,copyFileSync } from 'node:fs'
import { join } from 'node:path'
import { hash } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { setTimeout as pause } from 'node:timers/promises'
import { workspace } from '../live/workspace.mjs'
const [out,duration='0',...rest]=process.argv.slice(2)
assert.ok(!rest.length&&out?.endsWith('.json')&&/^\d{1,3}$/.test(duration))
const fd=openSync(out,'wx',0o600)
const root=workspace()
const now=()=>new Date().toISOString()
const started=performance.now()
const log={start:now(),minutes:Number(duration),commands:0,boots:0,denials:0,steps:[],outcome:'running'}
const privateRoot=join(root,'.claw-lab')
function save() {
  const buf=Buffer.from(JSON.stringify(log,null,2)+'\n')
  for(let pos=0;pos<buf.length;)pos+=writeSync(fd,buf,pos,buf.length-pos,pos)
  ftruncateSync(fd,buf.length)
  fsyncSync(fd)
}
function cli(args,expected=0) {
  const proc=spawnSync(process.execPath,['openclaw/judge.mjs','--offline',...args],{cwd:root,windowsHide:true,timeout:1000000,encoding:'utf8'})
  log.commands++
  assert.equal(proc.status,expected)
  if(expected===1){assert.equal(proc.stdout.trim(),'');return proc.stderr}
  return JSON.parse(proc.stdout)
}
const status=t=>cli(['status',t.id])
const file=(t,key)=>join(privateRoot,'runs',t.id,key+'.json')
const get=(t,key)=>readFileSync(file(t,key))
const sha=bytes=>hash('sha256',bytes)
const seen=new Set()
function verify(t) {
  assert.equal(t.phase,'awaiting-review')
  for(const [key,h] of [['input',t.input.inputHash],['report',t.packet.reportHash],['prepare',t.prepareHash],['evidence',t.evidenceHash]]) assert.equal(sha(get(t,key)),h)
  const p=JSON.parse(get(t,'evidence')).proof
  assert.equal(p.control.uid,p.worker.uid)
  assert.equal(p.ledgerBefore,p.ledgerAfter)
  assert.deepEqual(p.worker.report,JSON.parse(get(t,'report')))
  assert.ok(!seen.has(p.worker.challenge))
  seen.add(p.worker.challenge)
  for(const op of ['read','write']){
    assert.equal(p.control[op].id,p.worker[op].id)
    assert.equal(p.worker[op].code,'EACCES')
    log.denials++
  }
  log.boots++
  return t
}
const start=()=>verify(cli(['start','openshell']))
const child=t=>verify(cli(['recheck',t.id,'E004']))
const accept=(t,exit=0)=>cli(['approve',t.id,t.receipt],exit)
function list(filter) {
  const v=cli(['list',filter])
  assert.doesNotMatch(JSON.stringify(v),/"receipt":|B009|SLIP-|TX-|[a-f0-9]{64}|amount|notes/i)
  return v.items.map(x=>x.id)
}
// Stop only this disposable process after the exact rechecking checkpoint,
// while holding the real SQLite family lock. No ledger or guest is active.
function interrupt(t) {
  const url=pathToFileURL(join(root,'openclaw/plugin/guard.mjs')).href
  const result=spawnSync(process.execPath,['--input-type=module','-e',[
    'import {exclusive} from '+JSON.stringify(url),
    "import {readFileSync,writeFileSync} from 'node:fs'",
    'const id=process.argv[1]',
    "const path='.claw-lab/tickets/'+id+'.json'",
    "exclusive('.claw-lab',id,()=>{",
    " const state=JSON.parse(readFileSync(path))",
    " if(state.phase!=='awaiting-review')throw Error()",
    " state.phase='rechecking';state.history.push(state.phase)",
    " writeFileSync(path,JSON.stringify(state)+'\\n',{flush:true})",
    ' process.exit(37)',
    '})'
  ].join('\n'),t.id],{cwd:root,windowsHide:true,timeout:90000})
  assert.equal(result.status,37)
}
let original,current,one,two,other,orphan,expired
const steps=[
  ['fresh protected comparison',()=>{
    original=start()
    assert.equal(original.packet.summary.matchedCount,6)
    assert.equal(original.packet.reviews.length,5)
    return {originalPairs:6,openCases:5}
  }],
  ['discover open work and simulate a stopped reviewer',()=>{
    assert.deepEqual(list('pending'),[original.id])
    interrupt(original)
    assert.deepEqual(list('interrupted'),[original.id])
    return {interrupted:true}
  }],
  ['resume without deciding and rotate the receipt',()=>{
    current=cli(['recover',original.id])
    assert.equal(current.phase,'awaiting-review')
    assert.deepEqual(current.packet,original.packet)
    assert.notEqual(original.receipt,current.receipt)
    assert.match(accept(original,1),/Wrong packet receipt/)
    return {unchanged:true,oldReceiptBlocked:true}
  }],
  ['request fresh evidence for four rows',()=>{
    const req=cli(['request',current.id,'E004'])
    assert.deepEqual(req.bank,{B009:'',B010:''})
    assert.deepEqual(req.ledger,{L009:'',L010:''})
    one=child(current)
    assert.equal(one.packet.summary.matchedAmount,50000)
    return {requested:4,excluded:19}
  }],
  ['create independent evidence for the same case',()=>{
    two=child(current)
    assert.equal(one.packet.reportHash,two.packet.reportHash)
    assert.notEqual(one.evidenceHash,two.evidenceHash)
    assert.deepEqual(status(current),current)
    return {distinctProof:true}
  }],
  ['accept one supplement only',()=>{
    assert.equal(accept(one).phase,'delivery-acknowledged')
    assert.equal(accept(two,2).phase,'held')
    assert.deepEqual(status(current),current)
    return {oneAcknowledgement:true,duplicateHeld:true}
  }],
  ['different original with independent evidence',()=>{
    other=start()
    assert.equal(other.packet.reportHash,current.packet.reportHash)
    orphan=child(other)
    assert.equal(orphan.packet.reportHash,one.packet.reportHash)
    return {independentBatch:true}
  }],
  ['withdraw the other original',()=>{
    assert.equal(cli(['reject',other.id,other.receipt]).phase,'rejected')
    assert.equal(accept(orphan,2).phase,'held')
    assert.match(cli(['recover',orphan.id],1),/No interrupted/)
    return {withdrawnChildHeld:true,heldRecoveryBlocked:true}
  }],
  ['simulate an interrupted decision with the wrong proof',()=>{
    expired=start()
    interrupt(expired)
    for(const key of ['prepare','evidence']) copyFileSync(file(current,key),file(expired,key))
    return {sameReport:true}
  }],
  ['reject substituted evidence on recovery',()=>{
    const held=cli(['recover',expired.id],2)
    assert.equal(held.phase,'held')
    assert.equal(held.failedStep,'rechecking')
    assert.ok(!held.receipt)
    assert.deepEqual(list('held').sort(),[expired.id,two.id,orphan.id].sort())
    return {changedEvidenceHeld:true,heldCount:3}
  }],
  ['resume the original from the queue',()=>{
    assert.deepEqual(list('interrupted'),[])
    assert.deepEqual(list('pending'),[current.id])
    assert.deepEqual(status(current),current)
    assert.deepEqual(status(one).packet,one.packet)
    return {pending:1,originalUnchanged:true}
  }],
  ['final handoff and replay protection',()=>{
    const done=accept(current)
    assert.equal(done.phase,'delivery-acknowledged')
    assert.deepEqual(done.packet,original.packet)
    assert.match(accept(current,1),/No pending decision/)
    assert.equal(list('pending').length,0)
    return {openCases:done.packet.reviews.length,repeatBlocked:true}
  }]
]
try {
  save()
  for(const [i,[name,run]] of steps.entries()){
    const delay=60000*log.minutes*i/(steps.length-1)-(performance.now()-started)
    if(delay>0)await pause(delay)
    const entry={name,at:now()}
    log.steps.push(entry)
    try {entry.facts=run();entry.outcome='passed'}
    catch {entry.outcome='failed';throw Error('Step failed')}
    finally {save();console.log(entry.outcome,name)}
  }
  log.outcome='passed'
} catch {log.outcome='failed';process.exitCode=1}
finally {log.finished=now();log.elapsedSeconds=Math.round((performance.now()-started)/1000);save();closeSync(fd)}
