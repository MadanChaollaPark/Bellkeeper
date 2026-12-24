import { addWon, check, isDate, MAX_ROWS, rowId } from './schema.mjs'

const BANK = ['거래일자', '입금액', '거래번호', '입금자명', '메모']
const LEDGER = ['기장일자', '금액', '거래번호', '신도명', '비고']

// Read one logical record at a time. Never echo an input value in an error.
function* records(csv, source) {
  check(typeof csv === 'string' && csv.length <= 16 * 1024 * 1024,
    source + ' CSV missing or too large')
  check(!/[\0\uFFFD]/u.test(csv) && csv.isWellFormed(), source + ' CSV encoding error')
  let i = csv.startsWith('\uFEFF') ? 1 : 0
  let record = 0
  while (i < csv.length) {
    const where = source + ' record ' + (++record)
    check(record <= MAX_ROWS + 1, source + ' row limit exceeded')
    const fields = []
    while (true) {
      check(fields.length < 5, where + ' has too many columns')
      let field = ''
      if (csv[i] === '"') {
        i++
        while (true) {
          const end = csv.indexOf('"', i)
          check(end !== -1, where + ' has an unclosed quote')
          field += csv.slice(i, end)
          i = end + 1
          if (csv[i] !== '"') break
          field += '"'
          i++
        }
      } else {
        const start = i
        while (i < csv.length && !',\r\n"'.includes(csv[i])) i++
        field = csv.slice(start, i)
      }
      fields.push(field)
      if (i === csv.length) break
      const separator = csv[i++]
      if (separator === ',') continue
      check(separator === '\n' || separator === '\r', where + ' has invalid quoting')
      if (separator === '\r' && csv[i] === '\n') i++
      break
    }
    check(fields.length === 5, where + ' needs five columns')
    yield fields
  }
}

export function minimize(bankCsvString, ledgerCsvString) {
  // Only the equality relationship survives. Tokens are local to this pair.
  const aliases = new Map()
  let quarantinedNotes = 0

  function read(csv, header, source, prefix) {
    const input = records(csv, source)
    const first = input.next().value
    check(first && header.every((name, i) => first[i] === name), source + ' header invalid')
    const rows = []
    let total = 0
    for (const [date, won, reference, , note] of input) {
      const id = rowId(prefix, rows.length + 1)
      check(isDate(date), id + ' invalid date')
      check(/^(?:[1-9][0-9]*|[1-9][0-9]{0,2}(?:,[0-9]{3})+)$/.test(won),
        id + ' invalid KRW amount')
      const amount = Number(won.replaceAll(',', ''))
      total = addWon(total, amount)
      let ref = ''
      if (reference.trim()) {
        check(/^TX-[0-9]{6}$/.test(reference), id + ' invalid transaction reference')
        if (!aliases.has(reference)) {
          aliases.set(reference, 'R' + String(aliases.size + 1).padStart(6, '0'))
        }
        ref = aliases.get(reference)
      }
      if (note.trim()) quarantinedNotes++
      rows.push({ id, date, amount, ref })
    }
    return rows
  }

  const bank = read(bankCsvString, BANK, 'Bank', 'B')
  const ledger = read(ledgerCsvString, LEDGER, 'Ledger', 'L')
  return { bank, ledger, quarantinedNotes }
}
