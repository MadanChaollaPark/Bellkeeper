#!/usr/bin/env node
import { closeSync, fstatSync, openSync, readFileSync, writeFileSync } from 'node:fs'
import { ImportError, MAX_BYTES, toLedgerCsv } from './import.mjs'

const usage = 'Usage: node adapter/keumkang.mjs selection.tsv [--crosswalk trusted.tsv] [--out new.csv]'

function parseArgs([selection, ...rest]) {
  if (!selection || selection.startsWith('-')) throw new ImportError(usage)
  const options = { selection }
  for (let i = 0; i < rest.length; i += 2) {
    const flag = rest[i]
    const path = rest[i + 1]
    if (!['--crosswalk', '--out'].includes(flag) || !path || path.startsWith('-') ||
        Object.hasOwn(options, flag.slice(2))) {
      throw new ImportError(usage)
    }
    options[flag.slice(2)] = path
  }
  return options
}

function readInput(path, label) {
  let fd
  try {
    fd = openSync(path, 'r')
    const stat = fstatSync(fd)
    if (stat.isFile() && stat.size <= MAX_BYTES) return readFileSync(fd)
  } catch {
    // Filesystem errors can include private paths.
  } finally {
    if (fd !== undefined) closeSync(fd)
  }
  throw new ImportError('Cannot read ' + label + '. Supply a regular file of at most 16 MiB.')
}

function run(args) {
  if (args.length === 1 && ['--help', '-h'].includes(args[0])) {
    console.log(usage)
    console.log('Offline synthetic grid import. Default output is UTF-8 CSV on stdout.')
    console.log('Unmapped references stay blank. --out creates a new file only.')
    return
  }
  const { selection, crosswalk, out } = parseArgs(args)
  const csv = toLedgerCsv(readInput(selection, 'selection'),
    crosswalk ? readInput(crosswalk, 'crosswalk') : undefined)
  if (out) {
    try {
      writeFileSync(out, csv, { flag: 'wx', mode: 0o600 })
    } catch {
      throw new ImportError('Cannot write ledger. Check permissions, free space and that the path is new.')
    }
  } else {
    process.stdout.write(csv)
  }
}

process.stdout.on('error', () => {
  console.error('Cannot write to stdout.')
  process.exitCode = 1
})
try {
  run(process.argv.slice(2))
} catch (error) {
  console.error(error instanceof ImportError ? error.message : 'Ledger import failed.')
  process.exitCode = 1
}
