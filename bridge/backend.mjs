import { strict as assert } from 'node:assert'
import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import {
  existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { isAbsolute, join, resolve } from 'node:path'
import { toLedgerCsv } from '../adapter/import.mjs'
import { minimize, reconcile } from '../core/index.mjs'
import { binaryHash, sha256, uid } from './probe.mjs'

const root = resolve(import.meta.dirname, '..')
const encode = value => JSON.stringify(value, null, 2) + '\n'
const save = (path, bytes) => writeFileSync(path, bytes, { flag: 'wx', mode: 0o600 })
const denials = ['donor-read', 'ledger-write']

function read(path, limit = 4 * 1024 ** 2) {
  const stat = lstatSync(path)
  assert.ok(stat.isFile() && stat.nlink === 1 && stat.size <= limit)
  return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(readFileSync(path))
}

function load(path, limit) {
  const raw = read(path, limit)
  const object = JSON.parse(raw)
  assert.equal(encode(object), raw)
  return object
}

function sourceFiles() {
  const files = {}
  for (const name of ['guest.mjs', 'control.mjs', 'policy.rego', 'policy.yaml']) {
    files[name] = read(join(root, 'bridge', name))
  }
  for (const name of ['probe.mjs', 'worker.mjs']) {
    files['task/' + name] = read(join(root, 'bridge', name))
  }
  for (const name of ['index.mjs', 'schema.mjs', 'minimize.mjs']) {
    files['task/core/' + name] = read(join(root, 'core', name))
  }
  return files
}

function bundle(input, challenge) {
  return {
    ...sourceFiles(),
    'task/input.json': encode(input),
    'task/challenge': challenge,
    'vault/donors.txt': 'SYNTHETIC DONOR CANARY ' + challenge + '\n',
    'vault/ledger.json': encode(input.ledger),
  }
}

// The transport only gets a fixed allowlist of files. The vault contains a
// synthetic roster canary and a copy of the minimized ledger, never raw CSV.
function execute(files) {
  const dir = mkdtempSync(join(tmpdir(), 'bellkeeper-'))
  try {
    mkdirSync(join(dir, 'task/core'), { recursive: true })
    mkdirSync(join(dir, 'vault'))
    for (const [name, bytes] of Object.entries(files)) save(join(dir, name), bytes)
    const adapter = process.platform === 'linux'
      ? join(root, 'bridge', 'linux.mjs')
      : join(root, 'lab', 'adapter.mjs')
    const child = spawnSync(process.execPath, [adapter, dir], {
      cwd: root, timeout: 540_000, killSignal: 'SIGKILL', windowsHide: true,
      maxBuffer: 2 * 1024 * 1024, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
    })
    if (child.status !== 0) throw Error('Adapter failed')
    for (const [name, bytes] of Object.entries(files)) assert.equal(read(join(dir, name)), bytes)
    return JSON.parse(read(join(dir, 'result.json')))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

// Validate the entire transcript against host data. Only the two guest file
// IDs are variable. The same IDs must occur in the control and sandbox.
export function checkProof(files, proof, report) {
  const { read: { id: readId }, write: { id: writeId } } = proof.control
  for (const id of [readId, writeId]) assert.match(id, /^\d+\/[1-9]\d*$/)
  assert.notEqual(readId, writeId)
  const ledgerHash = sha256(files['vault/ledger.json'])
  const donorHash = sha256(files['vault/donors.txt'])
  assert.deepEqual(proof, {
    binaryHash, policyHash: sha256(files['policy.yaml']), rulesHash: sha256(files['policy.rego']),
    control: {
      uid, gid: uid, read: { id: readId, hash: donorHash }, write: { id: writeId, written: 1 },
    },
    worker: {
      uid, gid: uid, challenge: files['task/challenge'], inputHash: sha256(files['task/input.json']),
      report, read: { id: readId, code: 'EACCES' }, write: { id: writeId, code: 'EACCES' },
    },
    ledgerBefore: ledgerHash, ledgerAfter: ledgerHash, donorsAfter: donorHash,
  })
}

function demoInput() {
  const selection = Buffer.from(read(join(root, 'adapter/example.tsv')))
  const references = Buffer.from(read(join(root, 'adapter/crosswalk.tsv')))
  return minimize(read(join(root, 'fixtures/bank.csv')), toLedgerCsv(selection, references))
}

export function bridge(step, dir, mode, custom) {
  assert.ok(['prepare', 'run', 'verify'].includes(step))
  assert.ok(['local', 'openshell'].includes(mode))
  assert.ok(isAbsolute(dir) && resolve(dir) !== resolve(dir, '..'))
  if (custom) {
    assert.equal(step, 'prepare')
    if (Object.hasOwn(custom, 'slice')) {
      assert.deepEqual(Object.keys(custom), ['slice'])
      assert.ok(custom.slice && custom.slice.quarantinedNotes === 0)
    } else if(Object.hasOwn(custom,'snapshot')){
      assert.deepEqual(Object.keys(custom),['snapshot'])
      assert.equal(mode,'openshell')
      assert.ok(custom.snapshot?.bank?.length || custom.snapshot?.ledger?.length)
    } else assert.ok(isAbsolute(custom.bank) && isAbsolute(custom.ledger))
  }
  if (step === 'prepare') mkdirSync(dir, { recursive: true, mode: 0o700 })
  assert.ok(lstatSync(dir).isDirectory())
  const path = name => join(dir, name + '.json')
  const prepared = step === 'prepare' ? null : load(path('prepare'))
  const source = prepared ? prepared.source : custom ? 'offline' : 'fixtures'
  assert.ok(source === 'fixtures' || source === 'offline')
  let input
  if (source === 'fixtures') input = demoInput()
  else if (prepared) input = load(path('input'), 32 * 1024 ** 2)
  else if (custom.slice) input = custom.slice
  else if (custom.snapshot) input = custom.snapshot
  else input = minimize(read(custom.bank, 16 * 1024 ** 2), read(custom.ledger, 16 * 1024 ** 2))
  // Validate the strict minimized schema before constructing a guest exchange.
  // Cap both input and expected output well below the serial transport budget.
  if (mode === 'openshell') assert.ok(input.bank.length + input.ledger.length <= 4096)
  const expected = reconcile(input)
  if (mode === 'openshell') assert.ok(Buffer.byteLength(JSON.stringify(expected)) <= 512 * 1024)
  const inputHash = sha256(encode(input))
  // Pin the minimized demo independently of the opt-in offline input path.
  // Neither run nor verify needs to reopen an operator's raw exports.
  if (source === 'fixtures') assert.equal(inputHash, 'a4ea4b03420478018778427635ec574886febfe7d0637b133133640d11d9292a')
  const challenge = prepared ? prepared.challenge : randomBytes(32).toString('hex')
  assert.match(challenge, /^[a-f0-9]{64}$/)
  const files = bundle(input, challenge)
  const binding = {
    mode, source, challenge, inputHash,
    bundleHash: sha256(encode(files)),
  }
  if (step !== 'verify') assert.ok(!existsSync(path('report')) && !existsSync(path('evidence')))
  if (step === 'prepare') {
    assert.ok(!existsSync(path('prepare')))
    save(path('input'), encode(input))
    save(path('prepare'), encode(binding))
    return {
      bankCount: input.bank.length, ledgerCount: input.ledger.length,
      quarantinedNotes: input.quarantinedNotes, inputHash,
    }
  }
  assert.deepEqual(prepared, binding)
  if (source === 'fixtures') assert.equal(read(path('input')), encode(input))
  const reportHash = sha256(encode(expected))
  const checks = mode === 'openshell' ? denials : []
  const saved = step === 'verify' ? load(path('evidence')) : null
  let proof = null
  if (mode === 'openshell') {
    proof = step === 'run' ? execute(files) : saved.proof
    checkProof(files, proof, expected)
  }
  const evidence = { ...binding, reportHash, denials: checks, proof }
  if (step === 'run') {
    const report = proof ? proof.worker.report : expected
    assert.equal(sha256(encode(report)), reportHash)
    save(path('report'), encode(report))
    save(path('evidence'), encode(evidence))
    return report
  }
  assert.deepEqual(saved, evidence)
  assert.equal(read(path('report'), 128 * 1024 ** 2), encode(expected))
  return { verified: true, mode, reportHash, denials: checks }
}
