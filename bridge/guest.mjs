// Trusted launcher. Run once, as root, in a disposable offline Linux guest.
import { spawnSync } from 'node:child_process'
import {
  chmodSync, chownSync, constants, copyFileSync, lstatSync, mkdirSync, readFileSync,
  truncateSync, writeFileSync,
} from 'node:fs'
import { strict as assert } from 'node:assert'
import { binaryHash, donors, fileId, ledger, sha256, uid } from './task/probe.mjs'

const sandbox = '/usr/bin/openshell-sandbox'
const node = '/usr/bin/node'
const digest = file => sha256(readFileSync(file))
const env = { PATH: '/usr/bin:/bin', HOME: '/sandbox', LANG: 'C', TOKIO_WORKER_THREADS: '2' }

function launch(executable, args) {
  const result = spawnSync(executable, args, {
    cwd: '/bellkeeper', env, encoding: 'utf8', timeout: 120_000, killSignal: 'SIGKILL',
  })
  if (result.status !== 0) {
    console.error('Guest child failed', executable, result.status, result.error?.code,
      result.stderr?.slice(-2048), result.stdout?.slice(-1024))
    throw Error('Guest child failed')
  }
  return result.stdout
}

function run() {
  assert.equal(process.getuid(), 0)
  assert.equal(process.platform, 'linux')
  assert.equal(process.arch, 'x64')
  assert.equal(digest(sandbox), binaryHash)
  process.chdir('/bellkeeper')
  for (const dir of ['.', 'vault', 'task', 'task/core']) chmodSync(dir, 0o755)
  chmodSync(donors, 0o644)
  chmodSync(ledger, 0o666)
  mkdirSync('out', { mode: 0o700 })
  chownSync('out', uid, uid)
  const policy = '/etc/openshell/policy.yaml'
  mkdirSync('/etc/openshell', { recursive: true })
  copyFileSync('policy.yaml', policy, constants.COPYFILE_EXCL)
  const policyHash = digest(policy)
  const rulesHash = digest('policy.rego')
  const donorHash = digest(donors)
  const ledgerBefore = readFileSync(ledger)
  const readId = fileId(donors)
  const writeId = fileId(ledger)
  assert.notEqual(readId, writeId)

  // Use the same open flags and paths, actually read the canary and write a
  // byte. Restore the copy in place, retaining the original inode.
  const control = JSON.parse(launch(node, ['control.mjs']))
  assert.deepEqual(control, {
    uid, gid: uid, read: { id: readId, hash: donorHash }, write: { id: writeId, written: 1 },
  })
  assert.deepEqual(readFileSync(ledger), Buffer.concat([ledgerBefore, Buffer.from('!')]))
  truncateSync(ledger, ledgerBefore.length)
  assert.equal(digest(ledger), sha256(ledgerBefore))
  launch(sandbox, [
    '--mode=process', '--policy-rules', '/bellkeeper/policy.rego', '--policy-data', policy,
    '--workdir', '/bellkeeper/task', '--timeout', '90',
    '--', node, '/bellkeeper/task/worker.mjs',
  ])
  const output = 'out/worker.json'
  const stat = lstatSync(output)
  assert.ok(stat.isFile() && stat.uid === uid && stat.nlink === 1 && stat.size < 544 * 1024)
  const worker = JSON.parse(readFileSync(output))
  assert.equal(fileId(donors), readId)
  assert.equal(fileId(ledger), writeId)
  assert.equal(digest(donors), donorHash)
  assert.equal(digest(ledger), sha256(ledgerBefore))
  assert.equal(digest(policy), policyHash)
  assert.equal(digest('policy.rego'), rulesHash)
  assert.deepEqual(worker.read, { id: readId, code: 'EACCES' })
  assert.deepEqual(worker.write, { id: writeId, code: 'EACCES' })
  return {
    binaryHash, policyHash, rulesHash, control, worker,
    ledgerBefore: sha256(ledgerBefore), ledgerAfter: digest(ledger), donorsAfter: digest(donors),
  }
}

const result = JSON.stringify(run())
writeFileSync('/bellkeeper/result.json', result, { flag: 'wx', mode: 0o600 })
console.log('BELLKEEPER_RESULT=' + result)
