import { crc32, deflateRawSync } from 'node:zlib'
import { lstatSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { UsageError } from './common.mjs'

// Only the original public examples may enter a release. Someone may have
// replaced the samples with real exports while trying the tool locally.
const samples = new Map([
  ['openclaw/plugin/calendar.mjs', 'bc5f411dff0fef875b7dcec0d794de13a306c17f0bb2bd345d7ea68dca4467f4'],
  ['office/sample.mjs', 'b9b0ba8457f58667401891492619317c120fd89524487e4631dead75a18bc5c8'],
  ['office/bank.csv', 'aadcea98f1fa524179a0a1b81a72be18c90a312023798df7e29a4e8c038260b5'],
  ['office/example.json', '3cf8adba14e3fe19bb9956bbfd7effc3b9e5753c3fe4da13885356df00d3b0c5'],
  ['fixtures/receipts.json', '837ac5f290da3cca230b863a0f48f653ec8849d3e4f1ce88f5df139ea2531483'],
  ['fixtures/bank.csv', '9568b25e7f33c8ebf7b3a808644fa7c6a894b7ee4ce94d8bece20112b5b2d2c4'],
  ['fixtures/ledger.csv', 'f92c97eab76ec9f3b6c13315cce8933d9d164a62ec0c4eb04919516614af1ce9'],
  ['adapter/crosswalk.tsv', 'f0f7c0d2e8255f64829f119c130405b505b943d545560bdc7964cb61650e1d5a'],
  ['adapter/example.tsv', '56ea737e966f2ea41b5ef476327a330b31f292aca7f5b82eb5174e3b676bcfff'],
])

const privatePath = /(?:\b[a-z]:[\\/]|\/(?:Users|home|root)\/[^/\s]+\/|file:\/\/\/)/i
const secret = /-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:gh[pousr]_|github_pat_|sk-[\w-]*|AKIA)[a-z0-9_]{16,}|\bBearer\s+[\w.~-]{16,}|https?:\/\/[^\s/]+@/i

export function source(base, name) {
  let file = base
  for (const part of name.split('/')) {
    if (!/^(?:[a-z0-9_][a-z0-9._-]*|\.gitattributes|\.gitignore)$/i.test(part) ||
      part === 'node_modules') throw new UsageError('Unsafe file name in release list.')
    file = join(file, part)
    const stat = lstatSync(file, { throwIfNoEntry: false })
    if (!stat || stat.isSymbolicLink()) throw new UsageError('Missing or linked release source: ' + name)
  }
  const stat = lstatSync(file)
  if (!stat.isFile() || stat.nlink !== 1 || stat.size > 8 * 1024 * 1024) {
    throw new UsageError('Expected a small regular file: ' + name)
  }
  let bytes = readFileSync(file)
  let text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  // The Desk QA guide uses a generic Windows installation path. Keep the
  // command portable in the ZIP without relaxing path checks on source files.
  if (name === 'desk/README.md') {
    text = text.replace('C' + ':\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'PATH_TO_CHROMIUM')
    bytes = Buffer.from(text)
  }
  // The full CLI log contains workflow receipts. Refer readers to the
  // sanitized recording included in the distribution instead.
  if (name === 'openclaw/README.md') {
    text = text.replace('See [captured CLI output](transcript.json) for the checked example.',
      'Use node judge/run.mjs --replay from the project root to recheck the public capture.')
    bytes = Buffer.from(text)
  }
  if (text.includes('\0') || privatePath.test(text) || secret.test(text)) {
    throw new UsageError('Check for private paths, binary data or credentials in ' + name)
  }
  if (samples.has(name) && createHash('sha256').update(bytes).digest('hex') !== samples.get(name)) {
    throw new UsageError('Restore the original synthetic sample before packaging: ' + name)
  }
  return bytes
}

// Classic single-disk ZIP with DEFLATE, UTF-8 names, fixed 1980-01-01 dates,
// no comments or host metadata. The short, size-bounded list fits ZIP32.
export function archive(base, files) {
  const entries = []
  const directory = []
  let offset = 0
  for (const name of [...files].sort()) {
    const path = Buffer.from(name)
    const bytes = source(base, name)
    const compressed = deflateRawSync(bytes, { level: 9 })
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(0x800, 6)
    local.writeUInt16LE(8, 8)
    local.writeUInt16LE(33, 12)
    local.writeUInt32LE(crc32(bytes), 14)
    local.writeUInt32LE(compressed.length, 18)
    local.writeUInt32LE(bytes.length, 22)
    local.writeUInt16LE(path.length, 26)
    const index = Buffer.alloc(46)
    index.writeUInt32LE(0x02014b50)
    index.writeUInt16LE(20, 4)
    local.copy(index, 6, 4)
    index.writeUInt32LE(offset, 42)
    entries.push(local, path, compressed)
    directory.push(index, path)
    offset += local.length + path.length + compressed.length
  }
  const central = Buffer.concat(directory)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50)
  end.writeUInt16LE(files.length, 8)
  end.writeUInt16LE(files.length, 10)
  end.writeUInt32LE(central.length, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...entries, central, end])
}
