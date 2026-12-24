import { rowId, validate } from './schema.mjs'
export { minimize } from './minimize.mjs'

function classify(bank, ledger) {
  const b = bank[0]
  const l = ledger[0]
  if (!(b ?? l).ref) {
    if (bank.length > 1 || ledger.length > 1) {
      return ['Ambiguous deposits',
        'Compare the original receipts locally. Obtain a distinct reference for each deposit before pairing.']
    }
    return ['Missing reference',
      'Look up the original transfer and receipt locally. Confirm the reference before pairing.']
  }
  if (bank.length > 1 || ledger.length > 1) {
    const repeated = rows => rows.length > 1 &&
      rows.every(row => row.date === rows[0].date && row.amount === rows[0].amount)
    if (bank.length === 1 && repeated(ledger)) {
      return ['Possible ledger duplicate',
        'Compare both the receipt register and import history with the single bank deposit. Flag any repeated entry for approval.']
    }
    if (ledger.length === 1 && repeated(bank)) {
      return ['Possible bank duplicate',
        'Check the statement for separate transfers and overlapping exports before counting either copy.']
    }
    return ['Reused reference',
      'Verify each transfer against the original receipts. Resolve the repeated reference before pairing any entry.']
  }
  if (!b) return ['Missing from bank',
    'Check the statement period and payment method. Locate the deposit supporting the ledger entry.']
  if (!l) return ['Missing from ledger',
    'Check pending receipts and adjacent ledger dates for this deposit before proposing an entry.']
  if (b.date !== l.date && b.amount !== l.amount) return ['Date and amount mismatch',
    'Verify the receipt reference, original amount and posting date against the statement.']
  if (b.date !== l.date) return ['Date mismatch',
    'Compare the deposit date with the receipt and posting dates. Confirm any timing difference.']
  if (b.amount !== l.amount) return ['Amount mismatch',
    'Compare the deposit and receipt amounts in won. Check for a split payment or transcription error.']
  return null
}

const byId = (a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1))
const ids = rows => rows.map(row => row.id)
const sum = rows => rows.reduce((total, row) => total + row.amount, 0)

export function reconcile(minimized) {
  const { bankTotal, ledgerTotal } = validate(minimized)
  const groups = new Map()
  // Build complete groups before considering a pair. A duplicate anywhere
  // invalidates the reference, even if one candidate looks exact.
  for (const side of ['bank', 'ledger']) {
    for (const row of minimized[side].toSorted(byId)) {
      const key = row.ref || 'blank/' + row.date + '/' + row.amount
      if (!groups.has(key)) groups.set(key, { bank: [], ledger: [] })
      groups.get(key)[side].push(row)
    }
  }
  const matches = []
  const reviews = []
  for (const { bank, ledger } of groups.values()) {
    const exception = classify(bank, ledger)
    if (!exception) {
      matches.push({ bankId: bank[0].id, ledgerId: ledger[0].id, amount: bank[0].amount })
      continue
    }
    const [reason, action] = exception
    reviews.push({
      id: rowId('E', reviews.length + 1), reason,
      bankIds: ids(bank), ledgerIds: ids(ledger),
      bankAmount: sum(bank), ledgerAmount: sum(ledger), action,
    })
  }
  return {
    summary: {
      bankTotal, ledgerTotal, matchedCount: matches.length, matchedAmount: sum(matches),
      reviewCount: reviews.length, quarantinedNotes: minimized.quarantinedNotes,
    },
    matches, reviews,
  }
}
