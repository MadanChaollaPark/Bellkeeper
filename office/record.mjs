// Capture only a verified demonstration. No operator packet can enter the sample.
import {openCase,action} from './session.mjs'
import {spawnSync} from 'node:child_process'
import {writeFileSync} from 'node:fs'
import {sha} from './boundary.mjs'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const [target,...other]=process.argv.slice(2)
assert.ok(target&&other.length===0)
const r=spawnSync(process.execPath,['openclaw/judge.mjs','--offline','office','demo'],{
  cwd:resolve(import.meta.dirname,'..'),windowsHide:true,timeout:750000,encoding:'utf8'})
assert.equal(r.status,0)
const response=JSON.parse(r.stdout)
const {s}=openCase(response.id)
const {id,nonce,phase,capture}=s
assert.equal(s.kind,'sample')
assert.equal(phase,'awaiting-review')
assert.deepEqual(response,{...action('brief',id),reuseBlocked:true})
const data=JSON.stringify({id,nonce,phase,capture,response},null,2)+'\n'
assert.doesNotMatch(data,/SLIP-|TX-|SAMPLE-|"receipt":|"permit":|[가-힣]/)
writeFileSync(target,data,{flag:'wx'})
console.log(sha(data),response)
