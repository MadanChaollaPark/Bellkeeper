// Record only the two known synthetic cases. A new recording needs new pin
// values in judge/run.mjs and independent review before distribution.
import assert from 'node:assert/strict'
import { hash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { reviewPlan } from '../openclaw/plugin/plan.mjs'
import { check } from './run.mjs'
import { bridge } from '../bridge/backend.mjs'

const root=resolve(import.meta.dirname,'..')
const [target,...extra]=process.argv.slice(2)
if(!target || extra.length) throw Error('Usage: node judge/record.mjs NEW_DIRECTORY')
const out=resolve(target)
mkdirSync(out)
function cli(...args) {
  const child=spawnSync(process.execPath,['openclaw/judge.mjs','--offline',...args],{
    cwd:root, encoding:'utf8', windowsHide:true, timeout:700000
  })
  assert.ok(!child.error && child.status===0,'Check runtime and guest setup')
  return JSON.parse(child.stdout)
}
function save(state,dir,parent) {
  const {id, mode,source,phase,history,input,packet,origin,prepareHash,evidenceHash}=state
  assert.match(id,/^[a-f0-9]{16}$/)
  const run=join(root,'.claw-lab/runs',id)
  const capture=check(run,state,false,parent)
  const verify=bridge('verify',run,'openshell')
  const status={id,mode,source,phase,history,input,packet,origin,prepareHash,evidenceHash}
  const bytes=[]
  for(const key of ['input','report','prepare','evidence','verify','status']) {
    const value=key==='verify'? verify : key==='status'? status : JSON.parse(readFileSync(join(run,key+'.json')))
    const content=Buffer.from(JSON.stringify(value,null,2)+'\n')
    assert.doesNotMatch(content.toString(),/"receipt":|SLIP-|TX-|donor roster|Users\\/i)
    writeFileSync(join(dir,key+'.json'),content,{flag:'wx'})
    bytes.push(content)
  }
  console.log(id,hash('sha256',Buffer.concat(bytes)))
  return capture
}
const tools=cli('agent-demo')
const first=save(cli('status',tools.dispatch.id),out)
const {id}=first
const report=first.packet.report
const base={id,phase:'awaiting-review',mode:'openshell'}
const denials=first.packet.evidence.denials
assert.deepEqual(tools,{
  dispatch:{...base,blocked:denials,scope:'Review locally. No delivery decision or ledger change.'},
  brief:{...base,denials,...reviewPlan(report),remaining:0},
  reuseBlocked:true
})
const transcript=JSON.stringify(tools,null,2)+'\n'
assert.doesNotMatch(transcript,/"receipt":|SLIP-|TX-|[a-f0-9]{64}/i)
writeFileSync(join(out,'agent.json'),transcript,{flag:'wx'})
console.log('agent',hash('sha256',transcript))
mkdirSync(join(out,'recheck'))
save(cli('recheck',first.id,'E004'),join(out,'recheck'),first)
