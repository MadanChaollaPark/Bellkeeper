import { copyTree } from '../live/workspace.mjs'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { donors, ledger, sha256, uid } from '../bridge/probe.mjs'
import { reconcile } from '../core/index.mjs'

assert.equal(process.argv.length, 2, 'Usage: node controls/run.mjs')
assert.equal(process.platform, 'win32')
const root = resolve(import.meta.dirname, '..')
const row = { date: '2026-01-01', amount: 1234, ref: 'R000001' }
const input = { bank: [{ id: 'B001', ...row }], ledger: [{ id: 'L001', ...row }], quarantinedNotes: 0 }
const challenge = sha256('Bellkeeper synthetic filesystem controls')
const encode = value => JSON.stringify(value, null, 2) + '\n'
const expected = reconcile(input)
const cases = [
  { name: 'restricted', read: false, append: false },
  { name: 'roster read', read: true, append: false },
  { name: 'ledger write', read: false, append: true },
]

// Each test policy names only individual canary files in the vault.
function policyFor({ read, append }) {
  const ro = ['/usr', '/lib', '/lib64', '/proc', '/dev/urandom', '/bellkeeper/task']
  const rw = ['/dev/null', '/bellkeeper/out']
  if (read) ro.push(donors)
  if (append) rw.push(ledger)
  else ro.push(ledger)
  return `version: 1
filesystem_policy:
  include_workdir: false
  read_only: [${ro.join(', ')}]
  read_write: [${rw.join(', ')}]
landlock:
  compatibility: hard_requirement
process:
  run_as_user: sandbox
  run_as_group: sandbox
network_policies: {}
`
}

function trial(work, test) {
  const dir = mkdtempSync(join(work, 'exchange-'))
  mkdirSync(join(dir, 'task/core'), { recursive: true })
  const copy = (source, target) => copyFileSync(join(root, source), join(dir, target))
  copy('controls/guest.mjs', 'guest.mjs')
  copy('bridge/policy.rego', 'policy.rego')
  for (const file of ['probe.mjs', 'worker.mjs']) copy('bridge/' + file, 'task/' + file)
  for (const file of ['index.mjs', 'minimize.mjs', 'schema.mjs']) copy('core/' + file, 'task/core/' + file)
  const policy = policyFor(test)
  writeFileSync(join(dir, 'policy.yaml'), policy)
  writeFileSync(join(dir, 'task/input.json'), encode(input))
  writeFileSync(join(dir, 'task/challenge'), challenge)
  execFileSync(process.execPath, [join(work, 'lab/adapter.mjs'), dir], { windowsHide: true })
  const result = JSON.parse(readFileSync(join(dir, 'result.json')))
  const { worker } = result
  const rosterHash = sha256('SYNTHETIC ROSTER CANARY\n')
  assert.deepEqual(result, {
    policyHash: sha256(policy), rosterHash,
    ledgerHash: sha256(JSON.stringify(input.ledger) + (test.append ? '!' : '')),
    worker: {
      uid, gid: uid, challenge, inputHash: sha256(encode(input)), report: expected,
      read: { id: worker.read.id, ...test.read ? { hash: rosterHash } : { code: 'EACCES' } },
      write: { id: worker.write.id, ...test.append ? { written: 1 } : { code: 'EACCES' } },
    },
  })
  return {
    policy: test.name, rosterRead: worker.read.code ?? 'ALLOW', ledgerAppend: worker.write.code ?? 'ALLOW (1 byte)',
    reportSHA256: sha256(encode(worker.report)), policySHA256: result.policyHash,
  }
}

// The stock adapter writes ../.lab/last-serial.log. Keep it in a private lab.
const work = mkdtempSync(join(import.meta.dirname, '.trial-'))
try {
  for (const path of ['lab/adapter.mjs', 'lab/cpio.mjs', 'lab/integrity.mjs',
    '.lab/kernel', '.lab/base.cpio', '.lab/qemu']) {
    copyTree(join(root, path), join(work, path))
  }
  const results = cases.map(test => trial(work, test))
  assert.equal(new Set(results.map(r => r.reportSHA256)).size, 1)
  assert.equal(new Set(results.map(r => r.policySHA256)).size, cases.length)
  process.stdout.write(encode(results))
} finally {
  rmSync(work, { recursive: true, force: true })
}
