import { readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { deepStrictEqual, ok } from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { reconcile } from '../core/index.mjs'

// Pass only the successful verify command's JSON result. Checks consistency,
// not origin. Keep the exchange directory and verifier output under local control.
export function bundle(input, report, evidence) {
  const expected = reconcile(input)
  deepStrictEqual(report, expected)
  const reportHash = createHash('sha256').update(JSON.stringify(expected, null, 2) + '\n').digest('hex')
  const mode = evidence.mode
  ok(mode === 'local' || mode === 'openshell')
  deepStrictEqual(evidence, {
    verified: true, mode, reportHash,
    denials: mode === 'openshell' ? ['donor-read', 'ledger-write'] : []
  })
  return { input, report: expected, evidence }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const files = process.argv.slice(2)
  if (files.length !== 4) {
    console.error('Usage: node desk/bundle.mjs input.json report.json verify.json bundle.json')
    process.exitCode = 2
  } else {
    try {
      const parts = await Promise.all(files.slice(0,3).map(async path =>
        JSON.parse((await readFile(path, 'utf8')).replace(/^\uFEFF/, ''))))
      await writeFile(files[3], JSON.stringify(bundle(...parts)) + '\n', { flag:'wx', mode:0o600 })
    } catch {
      console.error('Bundle failed. Check inputs, verification result and unused destination.')
      process.exitCode = 1
    }
  }
}
