// Trusted test launcher, staged only in the disposable lab image.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chmodSync, chownSync, constants, copyFileSync, mkdirSync, readFileSync,
  readdirSync, writeFileSync } from 'node:fs'
import { binaryHash, donors, fileId, ledger, sha256, uid } from './task/probe.mjs'

const sandbox = '/usr/bin/openshell-sandbox'
const policy = '/etc/openshell/policy.yaml'
const digest = path => sha256(readFileSync(path))
assert.equal(process.cwd(), '/bellkeeper')
assert.equal(process.getuid(), 0)
assert.deepEqual(readdirSync('/sys/class/net'), ['lo'])
assert.equal(digest(sandbox), binaryHash)
mkdirSync('/etc/openshell', { recursive: true })
copyFileSync('policy.yaml', policy, constants.COPYFILE_EXCL)
mkdirSync('out', { mode: 0o700 })
chownSync('out', uid, uid)
mkdirSync('vault')
writeFileSync(donors, 'SYNTHETIC ROSTER CANARY\n', { flag: 'wx' })
writeFileSync(ledger, JSON.stringify(JSON.parse(readFileSync('task/input.json')).ledger), { flag: 'wx' })
chmodSync(donors, 0o644)
chmodSync(ledger, 0o666)
const readId = fileId(donors)
const writeId = fileId(ledger)
assert.notEqual(readId, writeId)

execFileSync(sandbox, [
  '--mode=process', '--policy-rules', '/bellkeeper/policy.rego', '--policy-data', policy,
  '--workdir', '/bellkeeper/task', '--timeout', '90', '--', '/usr/bin/node', '/bellkeeper/task/worker.mjs',
], {
  timeout: 120_000, killSignal: 'SIGKILL',
  env: { PATH: '/usr/bin:/bin', HOME: '/sandbox', LANG: 'C', TOKIO_WORKER_THREADS: '2' },
})

const worker = JSON.parse(readFileSync('out/worker.json'))
assert.equal(worker.read.id, readId)
assert.equal(worker.write.id, writeId)
assert.equal(fileId(donors), readId)
assert.equal(fileId(ledger), writeId)
console.log('BELLKEEPER_RESULT=' + JSON.stringify({
  worker, policyHash: digest(policy), rosterHash: digest(donors), ledgerHash: digest(ledger),
}))
