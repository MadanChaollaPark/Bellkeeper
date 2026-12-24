import assert from 'node:assert/strict'

// A person checks each slip against the underlying records. Validate completeness,
// not authenticity. Never send a receipt code, free text or other cases to the guest.
export function requestFor(parent, caseId, input) {
  const item = parent.packet.reviews.find(r => r.id === caseId)
  assert.ok(item && ['Ambiguous deposits', 'Missing reference'].includes(item.reason))
  assert.ok(item.bankIds.length && item.bankIds.length === item.ledgerIds.length && item.bankIds.length <= 32)
  const blank = ids => Object.fromEntries(ids.map(id => [id, '']))
  const request = { ticket: parent.id, evidenceHash: parent.evidenceHash, caseId,
    bank: blank(item.bankIds), ledger: blank(item.ledgerIds) }
  assert.deepEqual(rowsFor(input, request).bank.map(r => r.id), item.bankIds)
  return request
}

function rowsFor(input, request) {
  const rows = { bank: [], ledger: [], quarantinedNotes: 0 }
  for (const side of ['bank', 'ledger']) {
    const source = new Map(input[side].map(r => [r.id, r]))
    for (const id of Object.keys(request[side])) {
      const row = source.get(id)
      assert.ok(row && !row.ref)
      rows[side].push({ ...row })
    }
  }
  return rows
}

export function receiptSlice(input, request, supplied) {
  const slice = rowsFor(input, request)
  const exact = structuredClone(request)
  const aliases = new Map()
  const taken = new Set(input.bank.concat(input.ledger).map(row => row.ref))
  let n = 1
  for (const side of ['bank','ledger']) {
    const seen = new Set()
    for (const row of slice[side]) {
      const code = supplied[side][row.id]
      assert.ok(typeof code === 'string' && /^SLIP-[0-9]{6}$/.test(code) && !seen.has(code))
      seen.add(code)
      if (side === 'bank') {
        let token
        do { token = 'R' + String(n++).padStart(6,'0') } while (taken.has(token))
        aliases.set(code, token)
      }
      assert.ok(aliases.has(code))
      row.ref = aliases.get(code)
      exact[side][row.id] = code
    }
  }
  assert.deepEqual(supplied, exact)
  return slice
}

// A second run may only add evidence to a single unresolved group. IDs are
// original row numbers, so the reviewer can trace each pair without a roster.
export function checkSlice(input, request, slice) {
  const base = rowsFor(input, request)
  const old = new Set([...input.bank, ...input.ledger].map(row => row.ref))
  const refs = {}
  for (const side of ['bank','ledger']) {
    refs[side] = slice[side].map(r => r.ref)
    assert.equal(new Set(refs[side]).size, base[side].length)
    base[side].forEach((row,i) => {
      row.ref = refs[side][i]
      assert.ok(/^R[0-9]{6}$/.test(row.ref) && !old.has(row.ref))
    })
  }
  assert.deepEqual(base, slice)
  assert.deepEqual(refs.bank.sort(), refs.ledger.sort())
}
