import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, readFileSync, readdirSync, writeFileSync, copyFileSync } from 'node:fs'
import { join,resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { copyTree } from '../live/workspace.mjs'
import { scan,exchange } from './imports.mjs'
import { reviewPlan } from './plugin/plan.mjs'
import { minimize,reconcile } from '../core/index.mjs'

const root=resolve(import.meta.dirname,'..')
const sample=()=>minimize(...['bank','ledger'].map(f=>readFileSync(join(root,'fixtures',f+'.csv'),'utf8')))
const csv='date,amount,reference,name,memo\n'
const sampleRow='20261101,50000,Demo-0001,canary-not-public,do not forward'
function temp(t) {
  const path=mkdtempSync(join(tmpdir(),'보시 시험 '))
  t.after(()=>rmSync(path,{recursive:true,force:true,maxRetries:4}))
  return path
}
async function isolate(t){
  const dir=temp(t)
  for(const p of ['office/model.mjs','office/tasks.mjs','openclaw/plugin','openclaw/imports.mjs','openclaw/jobs.mjs','core','adapter','fixtures','bridge']) copyTree(join(root,p),join(dir,p))
  const inbox=join(dir,'.claw-lab/inbox')
  mkdirSync(inbox,{recursive:true})
  const path=name=>join(inbox,name)
  for(const side of ['bank','ledger'])writeFileSync(path(side+'.csv'),csv+sampleRow)
  const jobs=await import(pathToFileURL(join(dir,'openclaw/jobs.mjs')))
  const workflow=await import(pathToFileURL(join(dir,'openclaw/plugin/workflow.mjs')))
  return {dir,inbox,path,jobs,workflow}
}
test('English and Korean imports preserve equality, ignore column order and strip raw identifiers',()=>{
  const bank='memo,reference,date,name,amount\r\n"One ""note"",\r\ncontinued",A-001,2024/2/29,canary,"₩ 12,000"\r\n'
  const ledger='금액,거래번호,기장일자\n12000원,A-001,20240229'
  const data=exchange(bank,ledger)
  assert.equal(data.quarantinedNotes,1)
  assert.equal(reconcile(data).summary.matchedAmount,12000)
  assert.doesNotMatch(JSON.stringify(data),/canary|A-001|continued|One/)
  assert.equal(reconcile(exchange(bank,ledger.replace('A-001','a-001'))).matches.length,0)
  assert.equal(reconcile(exchange('date,amount\n2026-1-1,5000','date,amount\n2026.1.1,5000')).matches.length,0)
})
test('strictly reject malformed or ambiguous scalar data without reflecting a cell',()=>{
  const valid=csv+sampleRow
  for(const wrong of [
    valid.replace('20261101','20250229'),valid.replace('20261101','01/02/26'),valid.replace('20261101','2026.5/1'),
    ...['-1','0','+1','1.25','1e6','"5,00"','"120,00,000"','₩500원','9007199254740992','=42'].map(n=>valid.replace('50000',n)),
    valid.replace('reference','DATE'),valid.replace('name','address'),valid.replace('name',''),
    valid.replace('Demo-0001','TX-000000'),valid.replace('Demo-0001',' canary'),valid.replace('Demo-0001','=canary()'),
    valid+'oops"',valid+',canary',valid.replace('canary','"canary')
  ]) assert.throws(()=>exchange(wrong,valid),e=>e.name==='Error'&&!e.message.includes('canary'))
  assert.throws(()=>exchange(valid,valid+'\n'+sampleRow.replace('50000','9007199254740991')),/whole-won limit/)
})
test('CSV BOM, tabs, one-sided files, empty data, deliberate encoding choice and size limits',t=>{
  const dir=temp(t)
  const store=(name,v)=>writeFileSync(join(dir,name),v)
  store('bank.tsv','\uFEFFdate\tamount\treference\n2026-1-2\t1,000\tA-001')
  store('ledger.tsv','기장일자\t금액\t거래번호\n20260102\t1000원\tA-001')
  assert.equal(reconcile(scan(dir,'tabs').input).summary.matchedAmount,1000)
  for(const side of ['bank','ledger'])store(side+'.csv',csv)
  assert.throws(()=>scan(dir,'exchange'),/empty/)
  store('bank.csv',csv+sampleRow)
  assert.equal(scan(dir,'exchange').summary.oneSided,true)
  const krBytes=Buffer.concat([Buffer.from(csv+sampleRow),Buffer.from([0xb0,0xa1])])
  store('bank.csv',krBytes)
  assert.throws(()=>scan(dir,'exchange'),/encoding/)
  assert.equal(scan(dir,'korean-legacy').input.bank.length,1)
  store('bank.csv',csv+(sampleRow+'\n').repeat(4097))
  assert.throws(()=>scan(dir,'exchange'),/Too many/)
  assert.throws(()=>scan(dir,'../bank'),/Choose/)
})
test('Keumkang and canonical imports match only with an independently bound grid',t=>{
  const dir=temp(t)
  for(const [src,dst] of [['fixtures/bank.csv','bank.csv'],['fixtures/ledger.csv','ledger.csv'],['adapter/example.tsv','ledger.tsv'],['adapter/crosswalk.tsv','crosswalk.tsv']])
    copyFileSync(join(root,src),join(dir,dst))
  assert.deepEqual(scan(dir,'strict').input,sample())
  assert.deepEqual(scan(dir,'grid-linked').input,sample())
  assert.equal(scan(dir,'grid').summary.ledger.withoutReference,12)
  assert.equal(reconcile(scan(dir,'grid').input).matches.length,0)
  const old=readFileSync(join(dir,'ledger.tsv'),'utf8')
  writeFileSync(join(dir,'ledger.tsv'),old.replace('50,000','60,000').replace('2026','2025'))
  assert.throws(()=>scan(dir,'grid-linked'),/digest/)
})
test('file changes after scan stop authorization, and queued permissions contain only minimized rows',async t=>{
  const {path,dir,inbox,jobs}=await isolate(t)
  const initial=scan(inbox,'exchange')
  writeFileSync(path('bank.csv'),csv+sampleRow.replace('canary','other'))
  assert.throws(()=>jobs.queue('exchange',initial.summary.fingerprint),/changed/)
  const q=jobs.queue('exchange',scan(inbox,'exchange').summary.fingerprint)
  const files=join(dir,'.claw-lab/permissions')
  const names=readdirSync(files)
  assert.equal(names.length,1)
  const bytes=readFileSync(join(files,names[0]),'utf8')
  assert.ok(!bytes.includes(q.permit))
  assert.doesNotMatch(bytes,/canary|Demo-0001|do not forward|other/)
  assert.deepEqual(JSON.parse(bytes).input,initial.input)
  assert.throws(()=>jobs.localJob('cancel',['../']),/permission/)
  assert.deepEqual(jobs.localJob('cancel',[q.permit]),{cancelled:true})
  assert.throws(()=>jobs.dispatch(q.permit),/permission/)
  assert.deepEqual(readdirSync(files),[])
})
test('tampered, expired and spent permissions cannot run, and cleanup leaves valid grants intact',async t=>{
  const {jobs,dir}=await isolate(t)
  const folder=join(dir,'.claw-lab/permissions')
  const first=jobs.queue('demo')
  const file=join(folder,readdirSync(folder)[0])
  writeFileSync(file,readFileSync(file,'utf8')+' ')
  assert.throws(()=>jobs.dispatch(first.permit),/permission/)
  jobs.localJob('cancel',[first.permit])
  const stale=jobs.queue('demo'),second=jobs.queue('demo')
  t.mock.method(Date,'now',()=>Date.parse(stale.expiresAt)+120000)
  const current=jobs.queue('demo')
  assert.throws(()=>jobs.dispatch(stale.permit),/permission/)
  assert.deepEqual(jobs.discardExpired(),{expired:1})
  assert.throws(()=>jobs.dispatch(second.permit),/permission/)
  assert.equal(readdirSync(folder).length,1)
  jobs.localJob('cancel',[current.permit])
})
test('a missing sandbox holds delivery without retry or unprotected fallback',async t=>{
  const {jobs,dir}=await isolate(t)
  const grant=jobs.queue('demo')
  const run=jobs.dispatch(grant.permit)
  assert.equal(run.phase,'held')
  assert.equal(run.mode,'openshell')
  assert.equal(run.failedStep,'running')
  assert.throws(()=>jobs.dispatch(grant.permit),/permission/)
  assert.equal(readdirSync(join(dir,'.claw-lab/tickets')).length,1)
})
test('English and Korean plans explain offsets and plausible splits without merging cases',()=>{
  const original=reconcile(sample())
  for(const lang of ['en','ko']){
    const plan=reviewPlan(original,lang)
    assert.equal(plan.bankOver,100000)
    assert.equal(plan.ledgerOver,100000)
    assert.equal(plan.zeroCases,1)
    assert.deepEqual(plan.cases.map(r=>r.caseId),['E002','E003','E005','E001','E004'])
    assert.equal(plan.cases.at(-1).requestEligible,true)
  }
  const bank='date,amount,reference\n20261001,12000,ABC1'
  const ledger='date,amount,reference\n20261001,5000,ABC1\n20261001,7000,ABC1'
  const result=reconcile(exchange(bank,ledger))
  assert.equal(result.matches.length,0)
  assert.equal(reviewPlan(result).cases[0].task,'split')
  const simple='date,amount\n20260101,100'
  assert.equal(reviewPlan(reconcile(exchange(simple,simple))).eligible,1)
  assert.equal(reviewPlan(reconcile(exchange(simple,simple+'\n20260101,100'))).eligible,0)
  const rows='date,amount\n'+'20260101,100\n'.repeat(33)
  assert.equal(reviewPlan(reconcile(exchange(rows,rows))).eligible,0)
  assert.deepEqual(original,reconcile(sample()))
})
