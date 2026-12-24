import { isDeepStrictEqual } from 'node:util'
import { lstatSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { root, runNode, UsageError } from './common.mjs'
import { toLedgerCsv } from '../adapter/import.mjs'
import { minimize } from '../core/index.mjs'
import { bundle } from '../desk/bundle.mjs'

export function sampleInput() {
  const read = name => readFileSync(join(root, name))
  try {
    const bank = read('fixtures/bank.csv').toString('utf8')
    const ledger = toLedgerCsv(read('adapter/example.tsv'), read('adapter/crosswalk.tsv'))
    const input = minimize(bank, ledger)
    if (!isDeepStrictEqual(input, minimize(bank, read('fixtures/ledger.csv').toString('utf8')))) {
      throw new Error()
    }
    return input
  } catch {
    throw new UsageError('Restore the synthetic fixtures and the matching adapter sample and crosswalk.')
  }
}

export function bridge(step, dir, mode) {
  if (!['local', 'openshell'].includes(mode)) throw new UsageError('Choose --mode local or openshell.')
  const hint = {
    prepare: 'Check the sample files and choose a fresh, writable run directory.',
    run: mode === 'local' ? 'Check the local worker and prepared input.' :
      'Check the OpenShell lab setup. No fallback to local mode was attempted.',
    verify: 'Restore the unmodified run and use its original mode. No bundle was written.',
  }
  const output = runNode('bridge/cli.mjs', [step, '--run-dir', dir, '--mode', mode],
    'Bridge ' + step + ' failed. ' + hint[step], mode === 'openshell' ? 600_000 : 30_000)
  try { return JSON.parse(output) }
  catch { throw new UsageError('Expected JSON from bridge ' + step + '. Check the installed bridge version.') }
}

export function exportPacket(dir, mode, destination, expected, ticketHash) {
  // Only the verifier's public receipt is portable. Never copy the run directory,
  // raw evidence, logs, tickets, or any optional fields from a workflow state.
  const evidence = bridge('verify', dir, mode)
  let packet
  try {
    const read = name => {
      const file = join(dir, name)
      const stat = lstatSync(file)
      if (!stat.isFile() || stat.size > 1024 * 1024) throw new Error()
      return JSON.parse(readFileSync(file, 'utf8'))
    }
    if (evidence.mode !== mode || (ticketHash !== undefined && evidence.reportHash !== ticketHash) ||
      !isDeepStrictEqual(read('input.json'), expected)) throw new Error()
    packet = bundle(expected, read('report.json'), evidence)
  } catch {
    throw new UsageError('The run does not match the verified synthetic demo. No bundle was written.')
  }
  try {
    writeFileSync(destination, JSON.stringify(packet, null, 2) + '\n', { flag: 'wx', mode: 0o600 })
  } catch {
    throw new UsageError('Choose a new --out file in an existing writable directory. Existing files are preserved.')
  }
  return packet
}
