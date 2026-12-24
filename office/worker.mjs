import {readFileSync,writeFileSync} from 'node:fs'
import {roles,uid,probeAll,pathFor,sha} from './boundary.mjs'
import {perform} from './tasks.mjs'
import assert from 'node:assert/strict'

const role=process.argv[2]
assert.ok(roles.includes(role))
const status=readFileSync('/proc/self/status','utf8')
assert.ok(/^NoNewPrivs:\s+1$/m.test(status)&&/^Seccomp:\s+2$/m.test(status))
const raw=readFileSync(pathFor(role))
const {nonce,work}=JSON.parse(raw)
const report=perform(role,work)
const probes=probeAll()
writeFileSync('/bellkeeper/output/'+role+'/result.json',JSON.stringify({
  role,uid,nonce,input:sha(raw),report,probes
}),{flag:'wx',mode:0o600})
