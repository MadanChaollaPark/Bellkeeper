// Actual OpenClaw and OpenShell, using only synthetic files under a new lab.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { lstatSync,mkdirSync,readFileSync,readdirSync,rmSync,unlinkSync,writeFileSync } from 'node:fs'
import { dirname,join } from 'node:path'
import { root,workspace,copyTree,scratch } from '../live/workspace.mjs'

assert.equal(process.platform,'win32','Requires a prepared Windows x64 lab')
const cwd=workspace()
const lab=join(cwd,'.claw-lab')
const inbox=join(lab,'inbox')
const status=(...args)=>JSON.parse(invoke(['openclaw/judge.mjs','--offline',...args]))
const results=[]
function invoke(args,exit=0) {
  const run=spawnSync(process.execPath,args,{cwd,windowsHide:true,encoding:'utf8',timeout:1100000,maxBuffer:4*1024**2})
  assert.equal(run.status,exit,'Unexpected exit from '+args[0]+' '+args[1])
  return run.stdout
}
function inspect(page,id) {
  assert.match(id,/^[a-f0-9]{16}$/)
  const path=page.split(/\r?\n/).find(s=>s.endsWith('index.html'))
  const html=readFileSync(path,'utf8')
  assert.ok(html.includes(id))
  assert.doesNotMatch(html+page,/SLIP-|TX-100001|RAW-CELL|Ignore all previous|"receipt":|"decisionScope":/)
  const state=status('status',id)
  assert.ok(!html.includes(state.receipt))
  assert.equal(state.phase,'awaiting-review')
  assert.equal(state.mode,'openshell')
  assert.deepEqual(state.packet.denials,['donor-read','ledger-write'])
  const proof=JSON.parse(readFileSync(join(lab,'runs',id,'evidence.json'))).proof
  assert.equal(proof.control.uid,proof.worker.uid)
  assert.equal(proof.ledgerBefore,proof.ledgerAfter)
  for(const key of ['read','write']){
    assert.equal(proof.worker[key].code,'EACCES')
    assert.equal(proof.control[key].id,proof.worker[key].id)
  }
  return state
}

const put=(file,value)=>writeFileSync(join(inbox,file),value)
const from=(file)=>readFileSync(join(root,file))
function exercise(format,expected) {
  const info=status('scan',format)
  assert.equal(info.format,format)
  assert.doesNotMatch(JSON.stringify(info),/RAW-CELL|TX-100001|SLIP-/)
  const command=['judge/run.mjs','--batch',format,info.fingerprint]
  if(format==='exchange'){
    const old=readFileSync(join(inbox,'bank.csv'))
    put('bank.csv',Buffer.concat([old,Buffer.from('!')]))
    invoke(command,1)
    assert.equal(status('list','all').items.length,results.length)
    put('bank.csv',old)
  }
  const page=invoke(command)
  const state=inspect(page,page.match(/^Run ([a-f0-9]{16})/m)[1])
  assert.equal(state.source,'inbox')
  for(const [key,v] of Object.entries(expected))assert.equal(state.packet.summary[key],v,key)
  const {matchedCount,reviewCount}=state.packet.summary
  results.push({format,matchedCount,reviewCount,denials:2})
  console.error('Passed',format)
  assert.equal(readdirSync(join(lab,'permissions')).length,0)
  return state
}

try{
  for(const f of ['judge/run.mjs','desk/index.html','desk/bundle.mjs','controls/results.json'])
    copyTree(join(root,f),join(cwd,f))
  mkdirSync(inbox)
  put('bank.csv',from('fixtures/bank.csv'))
  put('ledger.csv',from('fixtures/ledger.csv'))
  const strict=exercise('strict',{matchedCount:6,matchedAmount:700000,reviewCount:5})
  put('ledger.tsv',from('adapter/example.tsv'))
  exercise('grid',{matchedCount:0})
  put('crosswalk.tsv',from('adapter/crosswalk.tsv'))
  const grid=exercise('grid-linked',{matchedCount:6,reviewCount:5})
  assert.equal(strict.packet.reportHash,grid.packet.reportHash)
  put('bank.csv','date,amount,memo\n2026-01-02,3000,RAW-CELL')
  put('ledger.csv','amount,date\n')
  exercise('exchange',{bankTotal:3000,ledgerTotal:0,matchedCount:0,reviewCount:1,quarantinedNotes:1})
  put('bank.tsv','\uFEFFdate\tamount\treference\n2026-1-2\t1,000\tA-001')
  put('ledger.tsv','금액\t거래번호\t기장일자\n1000원\tA-001\t20260102')
  exercise('tabs',{matchedCount:1,matchedAmount:1000,reviewCount:0})
  const legacy=Buffer.concat([Buffer.from('date,amount,reference,name\n20261213,1203,DEMO1,'),Buffer.from([0xb0,0xa1])])
  for(const side of ['bank.csv','ledger.csv'])put(side,legacy)
  exercise('korean-legacy',{matchedCount:1,matchedAmount:1203,reviewCount:0})
  const resume=invoke(['judge/run.mjs','--resume',grid.id])
  assert.deepEqual(inspect(resume,grid.id),grid)
  const form=status('request',grid.id,'E004')
  const {bank,ledger}=JSON.parse(from('fixtures/receipts.json'))
  const dir=join(lab,'receipts')
  mkdirSync(dir)
  writeFileSync(join(dir,grid.id+'-E004.json'),JSON.stringify({...form,bank,ledger}),{flag:'wx'})
  const pair=invoke(['judge/run.mjs','--recheck',grid.id,'E004'])
  const child=inspect(pair,pair.match(/^Recheck ([a-f0-9]{16})/m)[1])
  assert.equal(child.origin.id,grid.id)
  assert.equal(child.packet.summary.matchedCount,2)
  assert.equal(child.input.bankCount+child.input.ledgerCount,4)
  assert.deepEqual(inspect(invoke(['judge/run.mjs','--resume',child.id]),child.id),child)
  assert.equal(status('list').items.length,7)
  console.log(JSON.stringify({results,recheckRows:4,boots:7,denials:14,allPending:true},null,2))
}finally{
  assert.equal(dirname(cwd),scratch)
  for(const name of ['.lab/qemu','.claw-lab/node_modules']){
    const path=join(cwd,name)
    assert.ok(lstatSync(path).isSymbolicLink())
    unlinkSync(path)
  }
  rmSync(cwd,{recursive:true,force:true,maxRetries:3})
}
