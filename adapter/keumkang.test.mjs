import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, rmdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { minimize, reconcile } from '../core/index.mjs'
import { ImportError, MAX_BYTES, toLedgerCsv } from './import.mjs'

const here = import.meta.dirname
const example = readFileSync(join(here, 'example.tsv'))
const crosswalk = readFileSync(join(here, 'crosswalk.tsv'))
const bank = readFileSync(join(here, '../fixtures/bank.csv'), 'utf8')
const ledger = readFileSync(join(here, '../fixtures/ledger.csv'), 'utf8')
const headings = '계정과목\t날짜\t내용\t금액\n'
const firstLine = '기장일자,금액,거래번호,신도명,비고\n'
const row = (date, amount) => '가상계정\t' + date + '\tTX-300111 비공개\t' + amount + '\n'
const bytes = value => Buffer.from(value)
const run = (...args) => spawnSync(process.execPath, ['keumkang.mjs', ...args],
  { cwd: here, encoding: 'utf8', windowsHide: true })

test('default CLI to core keeps every ledger row in review', () => {
  const result = run('example.tsv')
  assert.equal(result.status, 0, result.stderr)
  assert.equal(result.stderr, '')
  assert.ok(result.stdout.startsWith(firstLine))
  assert.equal(result.stdout.trimEnd().split('\n').length, 13)
  for (const line of result.stdout.trimEnd().split('\n').slice(1)) {
    assert.match(line, /^\d{4}-\d\d-\d\d,\d+,,,$/)
  }
  const data = minimize(bank, result.stdout)
  assert.ok(data.ledger.every(entry => entry.ref === ''))
  const { matches, reviews, summary } = reconcile(data)
  assert.equal(matches.length, 0)
  assert.equal(summary.ledgerTotal, 1_000_000)
  assert.deepEqual(reviews.flatMap(r => r.ledgerIds).sort(), data.ledger.map(r => r.id))
})

test('bound CLI import reproduces the complete synthetic core result, including duplicate and blanks', () => {
  const result = run('example.tsv', '--crosswalk', 'crosswalk.tsv')
  assert.equal(result.status, 0, result.stderr)
  assert.equal(result.stderr, '')
  for (const line of result.stdout.trimEnd().split('\n').slice(1)) {
    assert.match(line, /^\d{4}-\d\d-\d\d,\d+,(TX-\d{6})?,,$/)
  }
  const data = minimize(bank, result.stdout)
  assert.deepEqual(data, minimize(bank, ledger))
  const report = reconcile(data)
  assert.deepEqual(report, reconcile(minimize(bank, ledger)))
  assert.equal(report.summary.matchedCount, 6)
  assert.equal(report.summary.reviewCount, 5)
  assert.equal(report.summary.quarantinedNotes, 1)
})

test('BOM, CRLF, Korean dates, leap day and won normalize while source fields stay local', () => {
  const secret = '이름=가상,TX-123456\t2024년 2월 29일\t=가상설명 TX-222222\t1,000 원'
  const input = '\uFEFF' + headings + secret + '\n' + row('2024. 02. 29.', '1000원') +
    row('2024/2/29', '1,000') + row('20240229', '1000') + row('2024-2-29', '1000')
  assert.equal(toLedgerCsv(bytes(input.trimEnd().replaceAll('\n', '\r\n'))),
    firstLine + '2024-02-29,1000,,,\n'.repeat(5))
})

test('rejects ambiguous grids, bad encoding and resource limits', () => {
  const valid = row('2026-11-01', '19')
  for (const text of ['', headings, valid, headings.replace('날짜', '일자') + valid,
    headings + valid + '\n', headings + valid.replace('\t', ','),
    headings + valid.replace('비공개', '비\t공개'), headings + valid.replace('비공개', '비\n공개'),
    headings + '"' + valid, headings + valid.replace('비공개', '\0'),
    headings + valid.replace('비공개', '\uFFFD'), headings + valid.repeat(100_001)]) {
    assert.throws(() => toLedgerCsv(bytes(text)), ImportError)
  }
  assert.throws(() => toLedgerCsv(Buffer.from([0xff])), /UTF-8/)
  assert.throws(() => toLedgerCsv(Buffer.alloc(MAX_BYTES + 1)), /16 MiB/)
})

test('rejects invalid calendar dates, malformed and unsafe amounts without leaking cells', () => {
  for (const date of ['1900-02-29', '2026. 2. 29.', '2026년 13월 1일', '20261131', '2026/1-1',
    '26-11-01', '0000-01-01', '2026-11-01T09:00', '비공개']) {
    assert.throws(() => toLedgerCsv(bytes(headings + row(date, '1'))),
      { message: 'Invalid date at selection row 1.' })
  }
  const entry = amount => row('2026-11-01', amount)
  for (const amount of ['0', '-1', '1,00', '1,000,00', '00,010', '1.25', '+1', '1e6', '=1', '비공개', '']) {
    assert.throws(() => toLedgerCsv(bytes(headings + entry(amount))),
      { message: 'Expected positive whole won at selection row 1.' })
  }
  assert.throws(() => toLedgerCsv(bytes(headings + entry('9007199254740992'))), /safe whole won/)
  assert.throws(() => toLedgerCsv(bytes(headings + entry('9007199254740991') + entry('1'))),
    /safe whole won at selection row 2/)
})

test('a crosswalk binds every byte, including discarded cells, row order, BOM and line endings', () => {
  const original = example.toString()
  const shuffled = original.split('\n')
  // Swap entries with identical date and amount but different descriptions.
  ;[shuffled[6], shuffled[7]] = [shuffled[7], shuffled[6]]
  for (const variant of [original.replace('합성', '수정'), original.replace('보시금', '기부금'),
    shuffled.join('\n'), '\uFEFF' + original, original.replaceAll('\n', '\r\n'), original.trimEnd()]) {
    assert.equal(toLedgerCsv(bytes(variant)), toLedgerCsv(example))
    assert.throws(() => toLedgerCsv(bytes(variant), crosswalk), /SHA-256 mismatch/)
  }
})

test('malformed, duplicate and out-of-range assignments fail closed', () => {
  const prefix = crosswalk.toString().split('\n').slice(0, 2).join('\n') + '\n'
  for (const pair of ['', '0\tTX-100001', '13\tTX-100001', '01\tTX-100001', '1\tTX-100001\t가상',
    '1\tTX-100001\n1\tTX-100002', '1\tTX-100001\n1\tTX-100001', '1\t', '1\t=1',
    '1\ttx-100001', '1\tTX-100001 ', '1\tTX-10000', '1\tTX-1000001']) {
    assert.throws(() => toLedgerCsv(example, bytes(prefix + pair)), ImportError)
  }
  assert.throws(() => toLedgerCsv(example, bytes('row\treference\n1\tTX-100001')), /header/)
})

test('file output is UTF-8 and exclusive, failures produce no partial rows or private diagnostics', t => {
  const dir = mkdtempSync(join(here, '.test-'))
  const source = join(dir, 'private-name.tsv')
  const out = join(dir, 'ledger.csv')
  t.after(() => {
    rmSync(source, { force: true })
    rmSync(out, { force: true })
    rmdirSync(dir)
  })
  writeFileSync(source, example.toString() + row('bad-private-date', '1000'))
  for (const args of [[source, '--out', out], [source, '--crosswalk', 'crosswalk.tsv'],
    ['example.tsv', '--crosswalk', 'private-name-missing.tsv'],
    ['example.tsv', '--crosswalk'], ['example.tsv', '--out', out, '--out', out]]) {
    const failed = run(...args)
    assert.equal(failed.status, 1)
    assert.equal(failed.stdout, '')
    assert.doesNotMatch(failed.stderr, /private|비공개|가상|TX-|\.mjs:\d+/)
    assert.equal(existsSync(out), false)
  }
  const saved = run('example.tsv', '--out', out)
  assert.equal(saved.status, 0, saved.stderr)
  assert.equal(saved.stdout, '')
  assert.equal(run('example.tsv', '--out', out, '--crosswalk', 'crosswalk.tsv').status, 1)
  assert.equal(readFileSync(out, 'utf8'), toLedgerCsv(example))
})
