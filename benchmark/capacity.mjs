import { execFileSync } from 'node:child_process'
import { copyFileSync, readFileSync, mkdirSync, writeFileSync, existsSync, lstatSync, unlinkSync, rmSync } from 'node:fs'
import assert from 'node:assert/strict'
import { workspace, scratch, root } from '../live/workspace.mjs'
import { dirname, join } from 'node:path'

function experiment(cwd) {
  for(const folder of ['judge','desk','controls']) mkdirSync(join(cwd,folder))
  for(const path of ['judge/run.mjs','desk/index.html','desk/bundle.mjs','controls/results.json']) {
    copyFileSync(join(root,path),join(cwd,path))
  }
  const files=join(cwd,'.claw-lab','inbox')
  const receipts=join(cwd,'.claw-lab','receipts')
  assert.equal(existsSync(files),false)
  assert.equal(existsSync(receipts),false)
  mkdirSync(files)
  mkdirSync(receipts)
  for(const side of ['bank','ledger']) {
    const rows=[readFileSync(join(cwd,'fixtures',side+'.csv'),'utf8').split(/\r?\n/)[0]]
    for(let i=1;i<=2048;i++) {
      const ref=i<=2046?'TX-'+String(i).padStart(6,'0'):''
      const amount= side==='ledger' && i<=999 ? 25001:25000
      rows.push(['2026-12-12',amount,ref,'private-canary-name','private-canary-memo'].join(','))
    }
    writeFileSync(join(files,side+'.csv'),rows.join('\n')+'\n',{flag:'wx'})
  }
  const run=(...args)=>execFileSync(process.execPath,args,{cwd,encoding:'utf8',windowsHide:true,maxBuffer:4*1024*1024,timeout:1200000})
  const judge=(...flags)=>{
    const log=run('judge/run.mjs',...flags)
    const id=log.match(/^Run ([a-f0-9]{16})/m)[1]
    const child=log.match(/^Recheck ([a-f0-9]{16})/m)?.[1]
    const html=readFileSync(join(cwd,'.bellkeeper',child||id,'index.html'),'utf8')
    assert.doesNotMatch(html,/private-canary-|SLIP-|TX-000001|"receipt":/)
    assert.ok(html.includes('E1000')&&html.includes('"code":"EACCES"'))
    return {id,child}
  }
  const ticket=id=>JSON.parse(readFileSync(join(cwd,'.claw-lab','tickets',id+'.json')))
  const {id}=judge('--inbox')
  const first=ticket(id)
  assert.equal(first.packet.summary.matchedCount,1047)
  assert.equal(first.packet.summary.reviewCount,1000)
  assert.equal(first.input.bankCount+first.input.ledgerCount,4096)
  assert.deepEqual(first.packet.denials,['donor-read','ledger-write'])
  assert.equal(first.packet.reviews.at(-1).id,'E1000')
  const form=JSON.parse(run('openclaw/judge.mjs','--offline','request',id,'E1000'))
  assert.deepEqual(form.bank,{B2047:'',B2048:''})
  assert.deepEqual(form.ledger,{L2047:'',L2048:''})
  form.bank.B2047=form.ledger.L2048='SLIP-567896'
  form.bank.B2048=form.ledger.L2047='SLIP-112297'
  writeFileSync(join(receipts,id+'-E1000.json'),JSON.stringify(form),{flag:'wx'})
  const {child}=judge('--recheck',id,'E1000')
  const next=ticket(child)
  assert.equal(next.input.bankCount+next.input.ledgerCount,4)
  assert.equal(next.packet.summary.matchedAmount,50000)
  assert.deepEqual(next.packet.denials,first.packet.denials)
  assert.deepEqual(ticket(id),first)
  const data=JSON.parse(readFileSync(join(cwd,'.claw-lab','runs',child,'report.json')))
  assert.deepEqual(data.matches.map(x=>[x.bankId,x.ledgerId]),[['B2047','L2048'],['B2048','L2047']])
  return {
    original:{rows:first.input.bankCount+first.input.ledgerCount, pairs:first.packet.summary.matchedCount,
      cases:first.packet.summary.reviewCount,denials:first.packet.denials,reportHash:first.packet.reportHash},
    recheck:{caseId:next.origin.caseId,rows:next.input.bankCount+next.input.ledgerCount,
      pairs:next.packet.summary.matchedCount,denials:next.packet.denials,reportHash:next.packet.reportHash}
  }
}

assert.equal(process.platform,'win32','Requires the prepared Windows lab')
const cwd=workspace()
try {
  console.log(JSON.stringify(experiment(cwd),null,2))
} finally {
  assert.equal(dirname(cwd),scratch)
  for(const name of ['.lab/qemu','.claw-lab/node_modules']) {
    const dir=join(cwd,name)
    assert.ok(lstatSync(dir).isSymbolicLink())
    unlinkSync(dir)
  }
  rmSync(cwd,{recursive:true,force:true,maxRetries:3})
}
