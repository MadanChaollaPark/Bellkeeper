export const MAX_ROWS = 100_000

export function check(valid, message) {
  if (!valid) throw new Error(message)
}

export function rowId(prefix, n) {
  return prefix + String(n).padStart(3, '0')
}

export function isDate(value) {
  if (typeof value !== 'string' || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const days = [0, 31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  return year > 0 && day > 0 && day <= days[month]
}

export function addWon(total, amount) {
  check(Number.isSafeInteger(amount) && amount > 0 && Number.isSafeInteger(total + amount),
    'Invalid or overflowing positive KRW amount')
  return total + amount
}

function exactKeys(value, keys) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key))
}

function validateRows(rows, prefix) {
  check(Array.isArray(rows) && rows.length <= MAX_ROWS, 'Invalid row list')
  const seen = new Set()
  let total = 0
  for (const row of rows) {
    check(exactKeys(row, ['id', 'date', 'amount', 'ref']), 'Invalid row fields')
    const { id, date, amount, ref } = row
    check(typeof id === 'string' && /^[BL][0-9]{3,6}$/.test(id), 'Invalid row ID')
    const n = Number(id.slice(1))
    check(n > 0 && n <= MAX_ROWS && id === rowId(prefix, n) && !seen.has(id),
      'Invalid or duplicate row ID')
    seen.add(id)
    check(isDate(date), 'Invalid row date')
    check(ref === '' || (typeof ref === 'string' && /^R[0-9]{6}$/.test(ref) &&
      ref !== 'R000000' && Number(ref.slice(1)) <= 2 * MAX_ROWS), 'Invalid reference token')
    total = addWon(total, amount)
  }
  return total
}

export function validate(input) {
  check(exactKeys(input, ['bank', 'ledger', 'quarantinedNotes']), 'Invalid minimized input')
  const { bank, ledger, quarantinedNotes } = input
  const bankTotal = validateRows(bank, 'B')
  const ledgerTotal = validateRows(ledger, 'L')
  check(Number.isSafeInteger(quarantinedNotes) && quarantinedNotes >= 0 &&
    quarantinedNotes <= bank.length + ledger.length, 'Invalid note count')
  return { bankTotal, ledgerTotal }
}
