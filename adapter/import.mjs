import { createHash } from 'node:crypto'
import { addWon, isDate, MAX_ROWS } from '../core/schema.mjs'

export const MAX_BYTES = 16 * 1024 * 1024
const HEADER = '계정과목\t날짜\t내용\t금액'
const LEDGER = '기장일자,금액,거래번호,신도명,비고'

// Messages are shown outside the import boundary. Never include input values.
export class ImportError extends Error {}

function lines(bytes, label, limit) {
  if (!(bytes instanceof Uint8Array) || bytes.length > MAX_BYTES) {
    throw new ImportError(label + ' must be at most 16 MiB.')
  }
  let text
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    throw new ImportError(label + ' must be UTF-8.')
  }
  if (/[\0\uFFFD]|\r(?!\n)/u.test(text)) {
    throw new ImportError(label + ' has invalid characters or line endings.')
  }
  const rows = text.replace(/\r?\n$/, '').split(/\r?\n/, limit + 1)
  if (rows.length > limit) throw new ImportError(label + ' exceeds the row limit.')
  return rows
}

// Read only independently verified row assignments. Repeated references must
// reach reconciliation unchanged so that duplicate entries remain visible.
function references(bytes, selection, count) {
  const [binding, header, ...pairs] = lines(bytes, 'Crosswalk', MAX_ROWS + 2)
  const hash = /^sha256\t([0-9a-fA-F]{64})$/.exec(binding)?.[1]
  if (!hash || header !== 'row\treference' || !pairs.length) {
    throw new ImportError('Invalid crosswalk header or no mappings.')
  }
  if (hash.toLowerCase() !== createHash('sha256').update(selection).digest('hex')) {
    throw new ImportError('Crosswalk SHA-256 mismatch. Verify the original selection and row order.')
  }
  const refs = new Map()
  for (const [i, pair] of pairs.entries()) {
    const match = /^([1-9][0-9]*)\t(TX-[0-9]{6})$/.exec(pair)
    const row = Number(match?.[1])
    if (!match || row > count || refs.has(row)) {
      throw new ImportError('Invalid or repeated row mapping at crosswalk line ' + (i + 3) + '.')
    }
    refs.set(row, match[2])
  }
  return refs
}

function parseDate(value, row) {
  const date = value.trim()
  const parts = /^(\d{4}) *년 *(\d{1,2}) *월 *(\d{1,2}) *일$/.exec(date)
    ?? /^(\d{4}) *\. *(\d{1,2}) *\. *(\d{1,2}) *\.?$/.exec(date)
    ?? /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(date)
    ?? /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(date)
    ?? /^(\d{4})(\d{2})(\d{2})$/.exec(date)
  if (parts) {
    const [, year, month, day] = parts
    const iso = [year, month.padStart(2, '0'), day.padStart(2, '0')].join('-')
    if (isDate(iso)) return iso
  }
  throw new ImportError('Invalid date at selection row ' + row + '.')
}

function parseWon(value, row) {
  const won = value.trim()
  if (!/^[1-9][0-9]*(?: ?원)?$/.test(won) &&
      !/^[1-9][0-9]{0,2}(?:,[0-9]{3})+(?: ?원)?$/.test(won)) {
    throw new ImportError('Expected positive whole won at selection row ' + row + '.')
  }
  return Number(won.replaceAll(',', '').replace(/ ?원$/, ''))
}

// The inputs are bytes, so a re-encoding or newline change invalidates a
// crosswalk even when both selections would parse to identical ledger rows.
export function toLedgerCsv(selection, crosswalk) {
  const [header, ...rows] = lines(selection, 'Selection', MAX_ROWS + 1)
  if (header !== HEADER || !rows.length) {
    throw new ImportError('Expected the four Keumkang headings followed by at least one row.')
  }
  const refs = crosswalk === undefined ? new Map() : references(crosswalk, selection, rows.length)
  const output = [LEDGER]
  let total = 0
  for (const [i, line] of rows.entries()) {
    const row = i + 1
    const cells = line.split('\t', 5)
    if (cells.length !== 4 || cells.some(cell => cell.startsWith('"'))) {
      throw new ImportError('Expected four unquoted tab-separated fields at selection row ' + row + '.')
    }
    const date = parseDate(cells[1], row)
    const amount = parseWon(cells[3], row)
    try {
      total = addWon(total, amount)
    } catch {
      throw new ImportError('Amount or total exceeds safe whole won at selection row ' + row + '.')
    }
    output.push([date, amount, refs.get(row) ?? '', '', ''].join(','))
  }
  return output.join('\n') + '\n'
}
