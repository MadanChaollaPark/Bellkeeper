import { spawn, spawnSync } from 'node:child_process'
import { exclusive } from './plugin/guard.mjs'
import { copyTree } from '../live/workspace.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, copyFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { tmpdir } from 'node:os'
import { receiptSlice, checkSlice, requestFor } from './plugin/receipts.mjs'
import { sampleInput } from '../scripts/packet.mjs'
import { reconcile } from '../core/index.mjs'
const root = resolve(import.meta.dirname,'..')
const slips = JSON.parse(readFileSync(join(root,'fixtures/receipts.json')))
const input = sampleInput()
const ticket = { id:'0000000000000000', evidenceHash:'1'.repeat(64), packet:reconcile(input) }
const request = requestFor(ticket,'E004',input)
const filled = { ...request, bank:slips.bank, ledger:slips.ledger }
async function sandbox(t) {
  const dir = mkdtempSync(join(tmpdir(),'bellkeeper handoff '))
  t.after(()=>rmSync(dir,{recursive:true,force:true,maxRetries:3}))
  for (const name of ['openclaw/plugin','core','bridge','adapter','fixtures'])
    copyTree(join(root,name),join(dir,name))
  const location=join(dir,'.claw-lab')
  const run = (state,name) => join(location,'runs',state.id,name+'.json')
  const api=await import(pathToFileURL(join(dir,'openclaw/plugin/workflow.mjs')))
  return { ...api, run, location }
}

test('one ambiguous group can be revisited without other gifts, slip codes or memo counts',()=>{
  const before=structuredClone(input)
  const subset=receiptSlice(input,request,filled)
  checkSlice(input,request,subset)
  assert.deepEqual(input,before)
  assert.deepEqual(subset.bank.map(r=>r.id),['B009','B010'])
  assert.equal(subset.quarantinedNotes,0)
  assert.doesNotMatch(JSON.stringify(subset),/SLIP|R000001|B008|L008/)
  assert.deepEqual(reconcile(subset).matches,[
    {bankId:'B009',ledgerId:'L010',amount:25000},
    {bankId:'B010',ledgerId:'L009',amount:25000}])
  for (const change of [
    x=>{x.bank.B009=x.bank.B010},x=>{x.bank.B009='DECLINE'},x=>{x.ledger.L010='SLIP-999999'},
    x=>{x.ledger.L008='SLIP-240501'},x=>{delete x.bank.B009},x=>{x.ticket='b'.repeat(16)},
    x=>{x.evidenceHash='0'.repeat(64)},x=>{x.caseId='E002'},x=>{x.memo='must not leave local import'}
  ]) {
    const altered=structuredClone(filled)
    change(altered)
    assert.throws(()=>receiptSlice(input,request,altered))
  }
  for(const id of ['E001','E002','E003','E005','E999','../']) assert.throws(()=>requestFor(ticket,id,input))
  for(const change of [x=>x.bank[0].amount++,x=>x.ledger[0].date='2026-11-08',
    x=>x.ledger.reverse(),x=>x.ledger.push(input.ledger[0]),x=>x.bank[0].ref='R000001']) {
    const altered=structuredClone(subset)
    change(altered)
    assert.throws(()=>checkSlice(input,request,altered))
  }
})

test('substituting an internally valid run with the same report blocks approval',async t=>{
  const f=await sandbox(t)
  const a=f.start(), b=f.start()
  assert.equal(a.packet.reportHash,b.packet.reportHash)
  assert.notEqual(a.evidenceHash,b.evidenceHash)
  for(const name of ['prepare','evidence','input','report']) copyFileSync(f.run(a,name),f.run(b,name))
  assert.throws(()=>f.verifiedTicket(b.id))
  assert.equal(f.decide(b.id,b.receipt,'approve').phase,'held')
  assert.equal(f.decide(a.id,a.receipt,'approve').phase,'delivery-acknowledged')
})

test('delivery of a recheck requires its parent and leaves all original rows intact',async t=>{
  const f=await sandbox(t)
  const a=f.start()
  const child=f.followUp(a.id,'E004',true)
  assert.equal(child.phase,'awaiting-review')
  assert.equal(child.mode,a.mode)
  assert.equal(child.packet.summary.matchedAmount,50000)
  assert.deepEqual(f.inspect(a.id),a)
  assert.throws(()=>f.followUp(child.id,'E004',true))
  assert.ok(f.publicView(child,true).error)
  f.decide(a.id,a.receipt,'reject')
  assert.equal(f.decide(child.id,child.receipt,'approve').phase,'held')
  assert.throws(()=>f.followUp(a.id,'E004',true))
})

test('inbox uses only the independently completed form for this ticket',async t=>{
  const f=await sandbox(t)
  for(const sub of ['inbox','receipts']) mkdirSync(join(f.location,sub),{recursive:true})
  for(const name of ['bank.csv','ledger.csv']) copyFileSync(join(root,'fixtures',name),join(f.location,'inbox',name))
  const a=f.start('local','inbox')
  const form=f.followUp(a.id,'E004')
  const dest=join(f.location,'receipts',a.id+'-E004.json')
  assert.throws(()=>f.followUp(a.id,'E004',true))
  writeFileSync(dest,JSON.stringify(filled))
  assert.throws(()=>f.followUp(a.id,'E004',true))
  const valid=JSON.stringify({...form,bank:slips.bank,ledger:slips.ledger})
  writeFileSync(dest,valid.replace('{"ticket"', '{"ticket":"duplicate","ticket"'))
  assert.throws(()=>f.followUp(a.id,'E004',true))
  writeFileSync(dest,valid)
  const child=f.followUp(a.id,'E004',true)
  assert.equal(child.phase,'awaiting-review')
  assert.equal(f.decide(child.id,child.receipt,'approve').phase,'delivery-acknowledged')
  assert.equal(f.inspect(a.id).phase,'awaiting-review')
  for(const name of ['input','report','prepare','evidence'])
    assert.doesNotMatch(readFileSync(f.run(child,name),'utf8'),/SLIP|TX-|B008|L008/)
})

function rewrite(f,state) {
  writeFileSync(join(f.location,'tickets',state.id+'.json'),JSON.stringify(state)+'\n')
}
test('an abandoned recheck is reverified and requires a new decision receipt',async t=>{
  const f=await sandbox(t)
  const original=f.start()
  rewrite(f,{...original,phase:'rechecking',history:[...original.history,'rechecking']})
  assert.deepEqual(f.listTickets('interrupted').items.map(x=>x.id),[original.id])
  const restored=f.recover(original.id)
  assert.deepEqual(restored.packet,original.packet)
  assert.equal(restored.phase,'awaiting-review')
  assert.notEqual(restored.receipt,original.receipt)
  assert.throws(()=>f.decide(restored.id,original.receipt,'approve'),/Wrong packet/)
  assert.throws(()=>f.recover(restored.id),/No interrupted/)
  assert.equal(f.decide(restored.id,restored.receipt,'approve').phase,'delivery-acknowledged')
  assert.throws(()=>f.recover(restored.id),/No interrupted/)
})
test('interrupted verification needs intact output while unfinished execution stays held',async t=>{
  const f=await sandbox(t)
  for(const phase of ['preparing','running','verifying','rechecking']){
    const state=f.start()
    if(phase==='rechecking') {
      state.history.push(phase)
      writeFileSync(f.run(state,'report'),'{}')
    }else{
      state.history=state.history.slice(0,state.history.indexOf(phase)+1)
      delete state.packet
      delete state.receipt
    }
    state.phase=phase
    rewrite(f,state)
    const next=f.recover(state.id)
    if(phase==='verifying'){
      assert.equal(next.phase,'awaiting-review')
      assert.equal(next.packet.summary.matchedCount,6)
    }else{
      assert.equal(next.phase,'held')
      assert.equal(next.failedStep,phase)
      assert.ok(!next.receipt)
    }
  }
})
test('decisions on a receipt and its parent share a lock, cleared by process exit',async t=>{
  const f=await sandbox(t)
  const a=f.start(),b=f.followUp(a.id,'E004',true)
  const guard=pathToFileURL(join(root,'openclaw/plugin/guard.mjs')).href
  const script="import {exclusive} from "+JSON.stringify(guard)+";exclusive(process.argv[1],process.argv[2],()=>process.exit(24))"
  const probe=()=>spawnSync(process.execPath,['--input-type=module','-e',script,f.location,a.id],{windowsHide:true,encoding:'utf8',timeout:20000})
  exclusive(f.location,a.id,()=>{
    const c=probe()
    assert.equal(c.status,1)
    assert.match(c.stderr,/Review busy/)
    assert.throws(()=>f.decide(b.id,b.receipt,'approve'),/Review busy/)
    assert.throws(()=>f.recover(a.id),/Review busy/)
  })
  assert.equal(probe().status,24)
  assert.equal(f.decide(b.id,b.receipt,'approve').phase,'delivery-acknowledged')
  assert.equal(f.inspect(a.id).phase,'awaiting-review')
})
test('two independent simultaneous decisions can acknowledge a case only once',async t=>{
  const f=await sandbox(t)
  const a=f.start(),b=f.followUp(a.id,'E004',true),c=f.followUp(a.id,'E004',true)
  const module=pathToFileURL(join(f.location,'..','openclaw/plugin/workflow.mjs')).href
  const code="import {decide} from "+JSON.stringify(module)+";try{decide(process.argv[1],process.argv[2],'approve')}catch{process.exitCode=3}"
  const race=s=>new Promise((done,reject)=>{
    const child=spawn(process.execPath,['--input-type=module','-e',code,s.id,s.receipt],{windowsHide:true,stdio:'ignore'})
    child.on('error',reject)
    child.on('exit',done)
  })
  await Promise.all([race(b),race(c)])
  for(const original of [b,c]){
    if(f.inspect(original.id).phase==='awaiting-review') f.decide(original.id,original.receipt,'approve')
  }
  assert.deepEqual([b,c].map(s=>f.inspect(s.id).phase).sort(),['delivery-acknowledged','held'])
})
test('list and recovery reject invalid histories, skip corrupt tickets and do not disclose case contents',async t=>{
  const f=await sandbox(t)
  const original=f.start()
  const broken={...original,id:'0123456789abcdef',history:['awaiting-review']}
  rewrite(f,broken)
  const rows=f.listTickets()
  assert.equal(rows.unreadable,1)
  assert.equal(rows.items.length,1)
  assert.doesNotMatch(JSON.stringify(rows),/TX-|1000000|B001|receipt"|[a-f0-9]{64}/)
  assert.throws(()=>f.recover(broken.id))
  assert.throws(()=>f.listTickets('__proto__'))
  assert.throws(()=>f.listTickets('pending','../'))
  assert.equal(f.decide(original.id,original.receipt,'reject').phase,'rejected')
  assert.equal(f.listTickets().items.length,0)
  assert.equal(f.listTickets('closed').items.length,1)
})

test('agent status and reviews refuse changed packet contents before disclosure',async t=>{
  const f=await sandbox(t)
  const original=f.start()
  assert.equal(f.publicView(original,true).summary.matchedCount,6)
  const changed=structuredClone(original)
  changed.packet.summary.matchedCount=10
  assert.ok(f.publicView(changed,true).error)
  assert.ok(f.publicView({...original,receipt:'0'.repeat(16)},false).error)
  rewrite(f,changed)
  assert.equal(f.decide(original.id,original.receipt,'approve').phase,'held')
})
