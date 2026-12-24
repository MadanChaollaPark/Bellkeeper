import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { bridge } from '../bridge/backend.mjs'
import { reconcile, minimize } from '../core/index.mjs'
import { batch, trial } from '../benchmark/trial.mjs'
import { hash } from 'node:crypto'

function makeRows(side, n, refOffset = 0) {
  return Array.from({length:n},(_,i)=>({
    id:side+String(i+1).padStart(3,'0'),date:'2026-12-17',amount:25000,
    ref:'R'+String(i+refOffset+1).padStart(6,'0')
  }))
}

test('protected preparation accepts 4,096 rows and rejects oversized input or output before writing', t=>{
  const base=mkdtempSync(join(tmpdir(),'bellkeeper-limits-'))
  t.after(()=>rmSync(base,{recursive:true,force:true}))
  const prepare=(name,slice)=>bridge('prepare',join(base,name),'openshell',{slice})
  const ok={bank:makeRows('B',2048),ledger:makeRows('L',2048),quarantinedNotes:0}
  const ready=prepare('at-limit',ok)
  assert.equal(ready.bankCount+ready.ledgerCount,4096)
  assert.equal(reconcile(ok).summary.matchedCount,2048)
  const tooMany={...ok,bank:makeRows('B',2049)}
  assert.throws(()=>prepare('rows',tooMany))
  const tooBig={...ok,ledger:makeRows('L',2048,2048)}
  assert.ok(Buffer.byteLength(JSON.stringify(reconcile(tooBig)))>512*1024)
  assert.throws(()=>prepare('bytes',tooBig))
  for (const dir of ['rows','bytes']) assert.deepEqual(readdirSync(join(base,dir)),[])
})

test('both protected benchmark summaries agree with the independent generation oracle and exact report bytes',()=>{
  const results=JSON.parse(readFileSync(new URL('../benchmark/protected-results.json',import.meta.url)))
  assert.equal(results.length,2)
  for(const [i,strip] of [false,true].entries()) {
    const expected=trial(strip)
    const report=reconcile(minimize(...batch(strip)))
    assert.deepEqual(results[i],{
      references:strip?'removed':'as generated',rowsPerSide:1200,
      verifiedPairs:expected.verifiedPairs,reviewGroups:expected.reviewGroups,
      mismatches:expected.reasons['Amount mismatch']??0,
      reportHash:hash('sha256',JSON.stringify(report,null,2)+'\n'),
      denials:['donor-read','ledger-write'],ledgerUnchanged:true
    })
  }
})
