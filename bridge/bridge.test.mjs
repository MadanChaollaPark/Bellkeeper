import { strict as assert } from 'node:assert'
import { spawnSync } from 'node:child_process'
import { hash } from 'node:crypto'
import {
  linkSync, mkdtempSync, readdirSync, readFileSync, rmSync, unlinkSync, writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'
import { minimize, reconcile } from '../core/index.mjs'
import { bridge } from './backend.mjs'

const root = resolve(import.meta.dirname, '..')
const json = value => JSON.stringify(value, null, 2) + '\n'
const read = path => readFileSync(path, 'utf8')
const sha = file => hash('sha256', readFileSync(file))
function fresh(t) {
  const dir = mkdtempSync(join(tmpdir(), 'bellkeeper test '))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

function call(step, dir, mode = 'local', extra = [], failure = false) {
  const result = spawnSync(process.execPath, [
    join(root, 'bridge/cli.mjs'), step, '--run-dir', dir, '--mode', mode, ...extra,
  ], { encoding: 'utf8', windowsHide: true, timeout: 600_000 })
  assert.equal(result.status, failure ? 1 : 0, result.stdout)
  assert.equal(result.stderr, '')
  assert.equal(result.stdout.trim().split('\n').length, 1)
  const value = JSON.parse(result.stdout)
  if (failure) {
    assert.deepEqual(Object.keys(value), ['error'])
    assert.ok(!value.error.includes(dir))
  }
  return value
}

test('Keumkang selection and checked crosswalk reproduce standalone fixtures', t => {
  const dir = fresh(t)
  const input = minimize(read(join(root, 'fixtures/bank.csv')), read(join(root, 'fixtures/ledger.csv')))
  const prepared = call('prepare', dir)
  assert.deepEqual(prepared, {
    bankCount: 11, ledgerCount: 12, quarantinedNotes: 1, inputHash: sha(join(dir, 'input.json')),
  })
  assert.deepEqual(JSON.parse(read(join(dir, 'input.json'))), input)
  const report = call('run', dir)
  assert.deepEqual(report, reconcile(input))
  assert.equal(report.summary.bankTotal, report.summary.ledgerTotal)
  assert.ok(report.reviews.length > 0)
  assert.deepEqual(call('verify', dir), {
    verified: true, mode: 'local', reportHash: sha(join(dir, 'report.json')), denials: [],
  })
  assert.equal(JSON.parse(read(join(dir, 'evidence.json'))).proof, null)
  assert.throws(() => bridge('run', dir, 'local'))
  assert.throws(() => bridge('prepare', dir, 'local'))
  assert.throws(() => bridge('verify', dir, 'openshell'))
})

test('offline operator inputs are used once and paths, names, references and memos stay out', t => {
  const dir = fresh(t)
  const bank = join(dir, 'private-bank.csv')
  const ledger = join(dir, 'private-ledger.csv')
  writeFileSync(bank, '거래일자,입금액,거래번호,입금자명,메모\n2026-01-01,300,TX-456789,가상홍,export me\n')
  writeFileSync(ledger, '기장일자,금액,거래번호,신도명,비고\n2026-01-01,300,TX-456789,가상홍,\n')
  const args = ['--bank', bank, '--ledger', ledger]
  call('prepare', dir, 'local', args.slice(0, 2), true)
  call('prepare', dir, 'local', args)
  unlinkSync(bank)
  unlinkSync(ledger)
  call('run', dir, 'local', args, true)
  assert.equal(call('run', dir).summary.matchedAmount, 300)
  assert.deepEqual(call('verify', dir).denials, [])
  for (const name of readdirSync(dir)) {
    const text = read(join(dir, name))
    assert.doesNotMatch(text, /가상홍|export me|TX-456789|private-(bank|ledger)|bellkeeper test/)
  }
})

function alternate(dir) {
  const bank = join(dir, 'other-bank.csv')
  const ledger = join(dir, 'other-ledger.csv')
  writeFileSync(bank, '거래일자,입금액,거래번호,입금자명,메모\n2026-02-02,1234,TX-323232,테스트,withheld memo\n')
  writeFileSync(ledger, '기장일자,금액,거래번호,신도명,비고\n2026-02-02,1234,,테스트,\n')
  return ['--bank', bank, '--ledger', ledger]
}

test('protected alternatives require both paths, exclude raw fields, and reject oversized batches', t => {
  const dir = fresh(t)
  const args = alternate(dir)
  call('prepare', dir, 'openshell', args.slice(2), true)
  assert.equal(call('prepare', dir, 'openshell', args).bankCount, 1)
  assert.doesNotMatch(read(join(dir, 'input.json')), /other-bank|테스트|withheld memo|TX-323232/)
  const large = fresh(t)
  const batch = alternate(large)
  const [header, row] = read(batch[1]).split('\n')
  writeFileSync(batch[1], header + '\n' + (row + '\n').repeat(4096))
  call('prepare', large, 'openshell', batch, true)
})

test('invalid flags, relative paths and state transitions fail with one JSON error', t => {
  const dir = fresh(t)
  call('prepare', 'relative-private-directory', 'local', [], true)
  call('prepare', dir, 'typo', [], true)
  call('prepare', dir, 'local', ['--mode', 'openshell'], true)
  call('run', dir, 'local', [], true)
  bridge('prepare', dir, 'openshell')
  assert.throws(() => bridge('run', dir, 'local'))
  assert.throws(() => bridge('verify', dir, 'openshell'))
})

test('missing, modified, linked, or stale inputs cannot be reconciled', t => {
  const dir = fresh(t)
  bridge('prepare', dir, 'local')
  const path = join(dir, 'input.json')
  const raw = read(path)
  unlinkSync(path)
  assert.throws(() => bridge('run', dir, 'local'))
  writeFileSync(path, raw.replace('50000', '51000'))
  assert.throws(() => bridge('run', dir, 'local'))
  writeFileSync(path, raw)
  linkSync(path, join(dir, 'linked'))
  assert.throws(() => bridge('run', dir, 'local'))
})

test('recomputes even if an altered report has a matching digest, rejects extra denial claims', t => {
  const dir = fresh(t)
  bridge('prepare', dir, 'local')
  const report = bridge('run', dir, 'local')
  const evidence = join(dir, 'evidence.json')
  const original = JSON.parse(read(evidence))
  writeFileSync(evidence, json({ ...original, denials: ['donor-read'] }))
  assert.throws(() => bridge('verify', dir, 'local'))
  writeFileSync(join(dir, 'report.json'), json({ ...report, reviews: [] }))
  writeFileSync(evidence, json({ ...original, reportHash: sha(join(dir, 'report.json')) }))
  assert.throws(() => bridge('verify', dir, 'local'))
})

test('real OpenShell proof requires both controls, same targets and UID, exact errors and intact hashes',
  { skip: process.env.BELLKEEPER_TEST_OPENSHELL !== '1' }, t => {
    const dir = fresh(t)
    call('prepare', dir, 'openshell')
    call('run', dir, 'openshell')
    assert.deepEqual(call('verify', dir, 'openshell').denials, ['donor-read', 'ledger-write'])
    const path = join(dir, 'evidence.json')
    const raw = read(path)
    for (const mutate of [
      p => { p.control.uid = 0 }, p => { p.worker.read.id = '0/1' },
      p => { p.worker.read.code = 'ENOENT' }, p => { p.worker.write.code = 'EROFS' },
      p => { delete p.control.write }, p => { p.control.read.hash = '' },
      p => { p.ledgerAfter = '' }, p => { p.binaryHash = '' }, p => { p.worker.challenge = '' },
      p => { p.worker.report.matches.pop() }, p => { p.policyHash = '' },
    ]) {
      const data = JSON.parse(raw)
      mutate(data.proof)
      writeFileSync(path, json(data))
      assert.throws(() => bridge('verify', dir, 'openshell'))
    }
  })

test('real alternate input with missing crosswalk stays unmatched even when won totals agree',
  { skip: process.env.BELLKEEPER_TEST_ALTERNATE !== '1' }, t => {
    const dir = fresh(t)
    const args = alternate(dir)
    call('prepare', dir, 'openshell', args)
    unlinkSync(args[1])
    unlinkSync(args[3])
    const report = call('run', dir, 'openshell')
    assert.equal(report.summary.matchedCount, 0)
    assert.equal(report.summary.bankTotal, 1234)
    assert.equal(report.summary.reviewCount, 2)
    assert.deepEqual(call('verify', dir, 'openshell').denials, ['donor-read', 'ledger-write'])
    assert.doesNotMatch(read(join(dir, 'evidence.json')), /other-bank|테스트|withheld memo|TX-323232/)
  })
