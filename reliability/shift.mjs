// Exercise only newly allocated synthetic tickets. Separate runtime home, networkless
// guest and case inputs. The CLI is restarted at every step, just like shift changes.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { hash } from 'node:crypto'
import { closeSync, copyFileSync, fsyncSync, ftruncateSync, openSync, readFileSync, writeSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { workspace } from '../live/workspace.mjs'

const [file, duration='0', ...extra] = process.argv.slice(2)
assert.ok(file?.endsWith('.json') && !extra.length && /^\d{1,3}$/.test(duration),
  'Usage: node reliability/shift.mjs new-results.json [minutes]')
const work = workspace()
const fd = openSync(file,'wx',0o600)
const now=()=>new Date().toISOString()
const time=performance.now()
const minutes=Number(duration)
const log={started:now(),minutes,outcome:'running',commands:0,boots:0,denials:0,steps:[]}
const sha=data=>hash('sha256',data)
function save() {
  const bytes=Buffer.from(JSON.stringify(log,null,2)+'\n')
  for(let i=0;i<bytes.length;) i+=writeSync(fd,bytes,i,bytes.length-i,i)
  ftruncateSync(fd,bytes.length)
  fsyncSync(fd)
}
function invoke(args,exit=0) {
  const c=spawnSync(process.execPath,['openclaw/judge.mjs','--offline',...args],
    {cwd:work, encoding:'utf8', timeout:700000, windowsHide:true})
  log.commands++
  if(c.error || c.status!==exit) throw Error('Unexpected CLI exit for '+args[0])
  return exit===1 ? c.stderr : JSON.parse(c.stdout)
}
const path=(t,key)=>join(work,'.claw-lab','runs',t.id,key+'.json')
const bytes=(t,k)=>readFileSync(path(t,k))
const seen=new Set()
function check(t) {
  assert.match(t.id,/^[a-f0-9]{16}$/)
  assert.equal(t.mode,'openshell')
  assert.equal(t.phase,'awaiting-review')
  const e=JSON.parse(bytes(t,'evidence'))
  const {worker:w, control:c, ledgerBefore,ledgerAfter}=e.proof
  assert.equal(t.evidenceHash,sha(bytes(t,'evidence')))
  assert.equal(t.prepareHash,sha(bytes(t,'prepare')))
  assert.equal(t.input.inputHash,sha(bytes(t,'input')))
  assert.equal(t.packet.reportHash,sha(bytes(t,'report')))
  assert.equal(w.inputHash,t.input.inputHash)
  assert.deepEqual(w.report,JSON.parse(bytes(t,'report')))
  assert.equal(c.uid,w.uid)
  assert.equal(c.write.written,1)
  assert.equal(ledgerBefore,ledgerAfter)
  assert.ok(!seen.has(w.challenge))
  seen.add(w.challenge)
  for(const op of ['read','write']) {
    assert.equal(w[op].id,c[op].id)
    assert.equal(w[op].code,'EACCES')
    log.denials++
  }
  log.boots++
  return t
}
function resume(t) {
  assert.deepEqual(invoke(['status',t.id]),t)
  for(const [k,digest] of [['evidence',t.evidenceHash],['prepare',t.prepareHash],['report',t.packet.reportHash],['input',t.input.inputHash]])
    assert.equal(sha(bytes(t,k)),digest)
}
const boot=()=>check(invoke(['start','openshell']))
const revisit=t=>check(invoke(['recheck',t.id,'E004']))
function approve(t) {
  const ok=invoke(['approve',t.id,t.receipt])
  assert.equal(ok.phase,'delivery-acknowledged')
  assert.deepEqual(ok.packet,t.packet)
  return ok
}
let original, second, scoped, replacement, stale
const steps=[
  ['first shift · open packet',()=>{
    original=boot()
    assert.equal(original.packet.summary.reviewCount,5)
    return {matched:6,exceptions:5,sourceRows:23}
  }],
  ['resume the same packet and issue a blank four-row form',()=>{
    resume(original)
    const req=invoke(['request',original.id,'E004'])
    assert.equal(req.evidenceHash,original.evidenceHash)
    assert.deepEqual(req.bank,{B009:'',B010:''})
    assert.deepEqual(req.ledger,{L009:'',L010:''})
    return {requested:4}
  }],
  ['refuse a receipt recheck for a duplicate ledger entry',()=>{
    assert.match(invoke(['recheck',original.id,'E003'],1),/Receipt check stopped/)
    resume(original)
    return {outOfScopeBlocked:true}
  }],
  ['another shift · same batch with independent evidence',()=>{
    second=boot()
    assert.equal(second.packet.reportHash,original.packet.reportHash)
    assert.notEqual(second.evidenceHash,original.evidenceHash)
    assert.match(invoke(['approve',second.id,original.receipt],1),/Wrong packet receipt/)
    return {wrongReceiptBlocked:true,independentEvidence:true}
  }],
  ['hold on substituted evidence even with an identical report',()=>{
    for(const key of ['prepare','evidence']) copyFileSync(path(original,key),path(second,key))
    const held=invoke(['approve',second.id,second.receipt],2)
    assert.equal(held.phase,'held')
    assert.equal(held.failedStep,'rechecking')
    assert.ok(!held.receipt)
    resume(original)
    return {swappedRunHeld:true}
  }],
  ['late receipts · recheck just four rows',()=>{
    scoped=revisit(original)
    const child=JSON.parse(bytes(scoped,'input'))
    assert.deepEqual(child.bank.map(x=>x.id),['B009','B010'])
    assert.deepEqual(child.ledger.map(x=>x.id),['L009','L010'])
    assert.equal(scoped.origin.evidenceHash,original.evidenceHash)
    assert.equal(scoped.packet.summary.matchedAmount,50000)
    assert.equal(scoped.packet.summary.matchedCount,2)
    assert.equal(scoped.packet.summary.reviewCount,0)
    assert.doesNotMatch(JSON.stringify(child),/SLIP|TX-|B008|L008/)
    resume(original)
    return {newPairs:2,rowsExcluded:19}
  }],
  ['separate case · prepare a withdrawal test',()=>{
    replacement=boot()
    stale=revisit(replacement)
    return {independentRecheck:true}
  }],
  ['decline the second batch and block its outstanding follow-up',()=>{
    assert.equal(invoke(['reject',replacement.id,replacement.receipt]).phase,'rejected')
    assert.equal(invoke(['approve',stale.id,stale.receipt],2).phase,'held')
    resume(original)
    resume(scoped)
    return {withdrawnParentBlocksChild:true}
  }],
  ['next shift · acknowledge linked evidence without changing the original',()=>{
    resume(scoped)
    scoped=approve(scoped)
    resume(original)
    return {recheckAcknowledged:true,originalStillPending:true}
  }],
  ['last shift · acknowledge original, verify both and reject duplicate decisions',()=>{
    original=approve(original)
    for(const t of [original,scoped]) {
      assert.match(invoke(['approve',t.id,t.receipt],1),/No pending decision/)
      resume(t)
    }
    assert.equal(original.packet.reviews.length,5)
    return {originalUnchanged:true,duplicatesBlocked:2}
  }]
]
try {
  save()
  for(const [i,[name,run]] of steps.entries()) {
    const wait=minutes*60000*i/(steps.length-1)-(performance.now()-time)
    if(wait>0) await sleep(wait)
    const step={name,at:now()}
    log.steps.push(step)
    try {
      step.facts=run()
      step.outcome='passed'
    } catch {
      step.outcome='failed'
      throw Error('Check failed')
    } finally { save(); console.log(step.outcome,name) }
  }
  log.outcome='passed'
} catch {
  log.outcome='failed'
  process.exitCode=1
} finally {
  log.finished=now()
  log.elapsedSeconds=Math.round((performance.now()-time)/1000)
  save()
  closeSync(fd)
}
