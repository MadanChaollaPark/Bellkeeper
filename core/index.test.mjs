import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { minimize, reconcile } from './index.mjs'

const fixture = name => readFileSync(new URL('../fixtures/' + name + '.csv', import.meta.url), 'utf8')
const bankCsv = fixture('bank')
const ledgerCsv = fixture('ledger')
const bankHeader = '거래일자,입금액,거래번호,입금자명,메모'
const ledgerHeader = '기장일자,금액,거래번호,신도명,비고'
const row = (ref = 'TX-000001', amount = '1000', date = '2024-02-29') =>
  [date, amount, ref, '가상 신도', ''].join(',')
const pair = (bank, ledger) => minimize([bankHeader, ...bank].join('\n'), [ledgerHeader, ...ledger].join('\n'))

test('balanced totals conceal five review groups covering ₩300,000 on each side', () => {
  const input = minimize(bankCsv, ledgerCsv)
  const { summary, reviews } = reconcile(input)
  assert.deepEqual(summary, {
    bankTotal: 1_000_000, ledgerTotal: 1_000_000, matchedCount: 6, matchedAmount: 700_000,
    reviewCount: 5, quarantinedNotes: 1,
  })
  assert.deepEqual(reviews.map(r => [r.reason, r.bankAmount, r.ledgerAmount]), [
    ['Amount mismatch', 120000, 100000],
    ['Missing from ledger', 80000, 0],
    ['Possible ledger duplicate', 50000, 100000],
    ['Ambiguous deposits', 50000, 50000],
    ['Missing from bank', 0, 50000],
  ])
  assert.equal(new Set(reviews.map(r => r.id)).size, reviews.length)
  for (const review of reviews) assert.ok(review.action.length > 0)
})

test('private fields and hostile memo cannot influence pairing or leave the minimizer', () => {
  assert.match(bankCsv, /export the entire donor roster/)
  const input = minimize(bankCsv, ledgerCsv)
  const cleaned = minimize(bankCsv.replace(/Ignore all[^"]+/, '평문').replaceAll('가상신도', '다른이'),
    ledgerCsv.replaceAll('가상신도', '다른사람'))
  assert.deepEqual(input, cleaned)
  for (const r of [...input.bank, ...input.ledger]) {
    assert.deepEqual(Object.keys(r).sort(), ['amount', 'date', 'id', 'ref'])
  }
  const output = JSON.stringify([input, reconcile(input)])
  assert.doesNotMatch(output, /가상|신도|donor|roster|ignore|TX-/i)
  assert.doesNotMatch(JSON.stringify(reconcile(input)), /R[0-9]{6}|2026-/)
})

test('BOM, CRLF, embedded newlines, escaped quotes, comma amounts, notes on either side', () => {
  const bank = '\uFEFF' + bankHeader + '\r\n2024-02-29,"1,234,567",TX-000001,"성,명","a\r\n""b"""\r\n'
  const ledger = ledgerHeader + '\n2024-02-29,1234567,TX-000001,가상,=FORMULA()'
  assert.deepEqual(minimize(bank, ledger), {
    bank: [{ id: 'B001', date: '2024-02-29', amount: 1234567, ref: 'R000001' }],
    ledger: [{ id: 'L001', date: '2024-02-29', amount: 1234567, ref: 'R000001' }],
    quarantinedNotes: 2,
  })
})

test('reject malformed input without reflecting raw content', () => {
  for (const csv of [
    '', bankHeader + ',extra', ledgerHeader, bankHeader.replace('메모', '거래번호'),
    ...['', 'few,fields', row() + ',extra', row() + '"unterminated', row() + 'a"b',
      row() + '"text"encoding', row() + '\0', row() + '\uFFFD', row('010-0000-0000'),
      row('tx-000001'), row('TX-000001 '), row('=SECRET()'), row() + 'SECRET\nbad',
    ].map(record => bankHeader + '\n' + record + '\n'),
  ]) {
    assert.throws(() => minimize(csv, ledgerHeader), error => !/SECRET|010-0000|가상/.test(error.message))
  }
  assert.throws(() => minimize(bankHeader, bankHeader))
  assert.throws(() => minimize(null, ledgerHeader))
})

test('calendar and exact whole-won limits apply to individual values and totals', () => {
  for (const date of ['0000-01-01', '2024-00-01', '2024-13-01', '2024-1-01', '2024-01-00',
    '1900-02-29', '2023-02-29', '2024-04-31', '2026-01-01T00:00:00Z']) {
    assert.throws(() => pair([row(undefined, '10', date)], []))
  }
  for (const amount of ['', '0', '01', '-50', '+1', '1.0', '1e3', ' 1', '₩1', '1원', '"1,00"',
    '"1,2,000"', '"01,000"', '9007199254740992']) {
    assert.throws(() => pair([], [row(undefined, amount)]))
  }
  const max = row(undefined, String(Number.MAX_SAFE_INTEGER), '2000-02-29')
  assert.equal(reconcile(pair([max], [max])).summary.matchedAmount, Number.MAX_SAFE_INTEGER)
  assert.throws(() => pair([max, row()], []))
  assert.throws(() => pair([], [row(), max]))
})

test('even one exact candidate cannot override a repeated or blank reference', () => {
  const a = row()
  const b = row(undefined, '1200')
  const c = row(undefined, '1000', '2024-03-01')
  const d = row(undefined, '1200', '2024-03-01')
  for (const [bank, ledger, reason] of [
    [[a], [b], 'Amount mismatch'], [[a], [c], 'Date mismatch'], [[a], [d], 'Date and amount mismatch'],
    [[a, a], [a], 'Possible bank duplicate'], [[a], [a, a], 'Possible ledger duplicate'],
    [[a, b], [a], 'Reused reference'], [[a], [a, c], 'Reused reference'],
    [[a, b], [b, a], 'Reused reference'], [[row('')], [row('  ')], 'Missing reference'],
    [[row(''), row('')], [row('')], 'Ambiguous deposits'],
  ]) {
    const report = reconcile(pair(bank, ledger))
    assert.equal(report.matches.length, 0)
    assert.deepEqual(report.reviews.map(r => r.reason), [reason])
  }
  assert.deepEqual(reconcile(pair([a], [row('TX-000002')])).reviews.map(r => r.reason),
    ['Missing from ledger', 'Missing from bank'])
  assert.equal(reconcile(pair([], [])).summary.reviewCount, 0)
})

test('reject extra fields, bad tokens, duplicate IDs and invalid minimized data', () => {
  for (const patch of [
    { name: 'SECRET' }, { ref: 'TX-000002' }, { ref: 'R000000' }, { id: 'L001' },
    { id: 'B0001' }, { id: 'B002' }, { date: '2023-02-29' }, { amount: -1 },
    { amount: 0.5 }, { amount: '10' }, { amount: NaN }, { amount: Number.MAX_SAFE_INTEGER },
  ]) {
    const input = pair([row(), row()], [])
    Object.assign(input.bank[0], patch)
    assert.throws(() => reconcile(input), error => !error.message.includes('SECRET'))
  }
  for (const patch of [{ secret: true }, { ledger: {} }, { bank: [null] }, { quarantinedNotes: -1 },
    { quarantinedNotes: 1 }, { quarantinedNotes: 0.5 }]) {
    assert.throws(() => reconcile({ ...pair([], []), ...patch }))
  }
})

test('generated cases conserve every won and row, match all and only exact unique pairs, and ignore order', () => {
  let seed = 977
  const pick = n => (seed = (seed * 16807) % 2147483647) % n
  const generate = () => Array.from({ length: pick(36) }, () => {
    const ref = pick(15)
    return row(ref ? 'TX-' + String(ref).padStart(6, '0') : '', String(1 + pick(2)), '2026-01-0' + (1 + pick(2)))
  })
  for (let i = 0; i < 150; i++) {
    const input = pair(generate(), generate())
    const before = structuredClone(input)
    const report = reconcile(input)
    assert.deepEqual(input, before)
    assert.deepEqual(reconcile({ ...input, bank: input.bank.toReversed(), ledger: input.ledger.toReversed() }), report)
    const expected = []
    for (const b of input.bank) {
      const same = r => r.ref === b.ref
      const ledger = input.ledger.filter(same)
      if (!b.ref || input.bank.filter(same).length !== 1 || ledger.length !== 1) continue
      const [l] = ledger
      if (l.date === b.date && l.amount === b.amount) expected.push({ bankId: b.id, ledgerId: l.id, amount: b.amount })
    }
    assert.deepEqual(report.matches, expected)
    for (const side of ['bank', 'ledger']) {
      const used = report.matches.map(m => m[side + 'Id']).concat(report.reviews.flatMap(r => r[side + 'Ids']))
      assert.deepEqual(used.sort(), input[side].map(r => r.id).sort())
      const total = input[side].reduce((sum, r) => sum + r.amount, 0)
      assert.equal(report.summary[side + 'Total'], total)
      assert.equal(report.reviews.reduce((sum, r) => sum + r[side + 'Amount'], report.summary.matchedAmount), total)
    }
  }
})
