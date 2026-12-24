import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { minimize, reconcile } from '../core/index.mjs'

// Label the intended outcomes before serializing either source. Only the CSVs
// reach Bellkeeper. The oracle retains direct links between the original rows.
const days = 24
const bank = [], ledger = [], pairs = [], exceptions = []
for (let day = 1; day <= days; day++) {
  const date = '2026-11-' + String(day).padStart(2, '0')
  const tx = n => 'TX-' + (100000 + day * 100 + n)
  const gift = (ref, thousands) => ({ date, ref, amount: thousands * 1000 })
  function review(reason, deposits, receipts) {
    bank.push(...deposits)
    ledger.push(...receipts)
    exceptions.push({ reason, deposits, receipts })
  }
  for (let i = 0; i < 42; i++) {
    const b = gift(tx(i), 10 * (i % 6 + 1))
    const l = { ...b }
    bank.push(b)
    ledger.push(l)
    pairs.push([b, l])
  }
  review('Amount mismatch', [gift(tx(42), 70)], [gift(tx(42), 80)])
  review('Amount mismatch', [gift(tx(43), 80)], [gift(tx(43), 70)])
  review('Reused reference', [gift(tx(44), 90), gift(tx(44), 100)],
    [gift(tx(44), 90), gift(tx(44), 100)])
  review('Ambiguous deposits', [gift('', 25), gift('', 25)], [gift('', 25), gift('', 25)])
  review('Missing reference', [gift('', 35)], [gift('', 35)])
  review('Missing from ledger', [gift(tx(45), 45)], [])
  review('Missing from bank', [], [gift(tx(46), 45)])
}

// 37 and 1,200 are coprime. Assign local IDs from the final CSV positions.
const receipts = ledger.map((_, i) => ledger[(37 * i + 19) % ledger.length])
for (const [prefix, rows] of [['B', bank], ['L', receipts]]) {
  rows.forEach((row, i) => { row.id = prefix + String(i + 1).padStart(3, '0') })
}
const sum = rows => rows.reduce((n, r) => n + r.amount, 0)
const ids = rows => rows.map(r => r.id).sort()
const total = sum(bank)
assert.equal(total, sum(receipts))

export function batch(strip = false) {
  function csv(header, rows) {
    return [header, ...rows.map(({ date, amount, ref }) =>
      `${date},${amount},${strip ? '' : ref},가상신도,`)].join('\n')
  }
  return [csv('거래일자,입금액,거래번호,입금자명,메모', bank),
    csv('기장일자,금액,거래번호,신도명,비고', receipts)]
}

export function trial(strip) {
  const input = minimize(...batch(strip))
  const { matches, reviews, summary } = reconcile(input)
  const expected = new Map((strip ? [] : pairs).map(([b, l]) => [b.id, l.id]))
  const remaining = new Map([...bank, ...receipts].map(r => [r.id, r.amount]))
  assert.equal(remaining.size, bank.length + receipts.length)
  function take(id) {
    const amount = remaining.get(id)
    assert.ok(remaining.delete(id), `Unknown or repeated row ${id}`)
    return amount
  }
  assert.equal(matches.length, expected.size)
  for (const { bankId, ledgerId, amount } of matches) {
    assert.equal(ledgerId, expected.get(bankId), bankId)
    assert.equal(amount, take(bankId))
    assert.equal(amount, take(ledgerId))
  }
  const reasons = {}
  const groups = new Map(exceptions.map(({ reason, deposits, receipts }) =>
    [ids(deposits).concat(ids(receipts)).join(','), reason]))
  for (const { bankIds, ledgerIds, bankAmount, ledgerAmount, reason } of reviews) {
    if (!strip) {
      const key = bankIds.toSorted().concat(ledgerIds.toSorted()).join(',')
      assert.equal(reason, groups.get(key), key)
    }
    for (const [prefix, rows, amount] of [['B', bankIds, bankAmount], ['L', ledgerIds, ledgerAmount]]) {
      assert.ok(rows.every(id => id.startsWith(prefix)))
      assert.equal(amount, rows.reduce((n, id) => n + take(id), 0))
    }
    reasons[reason] = (reasons[reason] ?? 0) + 1
  }
  assert.equal(remaining.size, 0)
  if (strip) {
    // Six repeated denominations and the two ₩25,000 gifts are ambiguous.
    assert.deepEqual(reasons, { 'Ambiguous deposits': days * 7, 'Missing reference': days * 6 })
  } else assert.equal(reviews.length, exceptions.length)
  assert.deepEqual(summary, {
    bankTotal: total, ledgerTotal: total, matchedCount: expected.size,
    matchedAmount: strip ? 0 : sum(pairs.map(([b]) => b)),
    reviewCount: reviews.length, quarantinedNotes: 0,
  })
  return { verifiedPairs: matches.length, matchedWon: summary.matchedAmount,
    reviewRowsPerSide: bank.length - matches.length, reviewGroups: reviews.length, reasons }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(JSON.stringify({
  synthetic: true, rowsPerSide: bank.length, wonPerSide: total,
  asGenerated: trial(false), allReferencesBlank: trial(true),
}, null, 2))
