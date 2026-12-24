// Windows only. Reuse already installed binaries, never an operator's inbox,
// configuration, guest log or ticket. No network or installation steps.
import { strict as assert } from 'node:assert'
import { execFileSync } from 'node:child_process'
import { hash } from 'node:crypto'
import { writeFileSync, readFileSync, mkdirSync, rmSync, unlinkSync, lstatSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { workspace, scratch } from '../live/workspace.mjs'
import { batch, trial } from './trial.mjs'
import { minimize, reconcile } from '../core/index.mjs'

const sha = v=>hash('sha256',v)
function run(root, strip) {
  const csv=batch(strip)
  const expected=trial(strip)
  const safe=minimize(...csv)
  const report=reconcile(safe)
  const inbox=join(root,'.claw-lab/inbox')
  for (const [i,name] of ['bank','ledger'].entries()) writeFileSync(join(inbox,name+'.csv'),csv[i])
  const cli=(...args)=>JSON.parse(execFileSync(process.execPath,args,{
    cwd:root,windowsHide:true,timeout:700000,stdio:['ignore','pipe','pipe'],maxBuffer:4*1024**2
  }))
  const state=cli('openclaw/judge.mjs','--offline','inbox','openshell')
  assert.equal(state.phase,'awaiting-review')
  assert.equal(state.source,'inbox')
  assert.match(state.id,/^[a-f0-9]{16}$/)
  const dir=join(root,'.claw-lab/runs',state.id)
  const read=name=>readFileSync(join(dir,name+'.json'))
  const check=cli('bridge/cli.mjs','verify','--mode','openshell','--run-dir',dir)
  assert.equal(check.verified,true)
  assert.deepEqual(JSON.parse(read('input')),safe)
  assert.deepEqual(JSON.parse(read('report')),report)
  assert.deepEqual(state.packet.reviews,report.reviews)
  assert.equal(state.packet.reportHash,check.reportHash)
  assert.equal(state.evidenceHash,sha(read('evidence')))
  const p=JSON.parse(read('evidence')).proof
  assert.equal(p.ledgerBefore,p.ledgerAfter)
  assert.deepEqual(p.worker.report,report)
  assert.equal(p.control.uid,p.worker.uid)
  for(const op of ['read','write']) {
    assert.equal(p.worker[op].id,p.control[op].id)
    assert.equal(p.worker[op].code,'EACCES')
  }
  return {references:strip?'removed':'as generated',rowsPerSide:safe.bank.length,
    verifiedPairs:expected.verifiedPairs,reviewGroups:expected.reviewGroups,
    mismatches:expected.reasons['Amount mismatch']??0,reportHash:check.reportHash,
    denials:check.denials,ledgerUnchanged:true}
}
assert.equal(process.platform,'win32','Requires the prepared Windows lab')
const root=workspace()
try {
  mkdirSync(join(root,'.claw-lab/inbox'))
  const results=[run(root,false),run(root,true)]
  console.log(JSON.stringify(results,null,2))
} finally {
  // Detach runtime junctions before removing this disposable workspace.
  assert.equal(dirname(root),scratch)
  for(const link of ['.lab/qemu','.claw-lab/node_modules']) {
    const dir=join(root,link)
    assert.ok(lstatSync(dir).isSymbolicLink())
    unlinkSync(dir)
  }
  rmSync(root,{recursive:true,force:true,maxRetries:3})
}
