import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { crc32, inflateRawSync } from 'node:zlib'
import { archive, source } from '../scripts/archive.mjs'
import { root } from '../scripts/common.mjs'

function temporary(t) {
  const dir = mkdtempSync(join(tmpdir(), 'bellkeeper-release-'))
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 3 }))
  return dir
}

test('ZIP is reproducible and contains only explicit, relative entries', t => {
  const base = temporary(t)
  const names = ['main.mjs', 'README.md']
  for (const name of [...names, '.env', 'unlisted.mjs']) writeFileSync(join(base, name), name + ' · 보시')
  const zip = archive(base, names)
  assert.deepEqual(zip, archive(base, names.toReversed()))
  const end = zip.length - 22
  assert.equal(zip.readUInt32LE(end), 0x06054b50)
  assert.equal(zip.readUInt16LE(end + 10), names.length)
  let index = zip.readUInt32LE(end + 16)
  for (const name of names.toSorted()) {
    assert.equal(zip.readUInt32LE(index), 0x02014b50)
    const length = zip.readUInt16LE(index + 28)
    assert.equal(zip.toString('utf8', index + 46, index + 46 + length), name)
    const local = zip.readUInt32LE(index + 42)
    assert.equal(zip.readUInt32LE(local), 0x04034b50)
    const start = local + 30 + length
    const bytes = inflateRawSync(zip.subarray(start, start + zip.readUInt32LE(index + 20)))
    assert.equal(crc32(bytes), zip.readUInt32LE(index + 16))
    assert.equal(bytes.toString(), name + ' · 보시')
    index += 46 + length
  }
  assert.equal(index, end)
})

test('refuse linked sources, hidden paths, changed examples and private material', t => {
  const base = temporary(t)
  const dir = join(base, 'fixtures')
  mkdirSync(dir)
  writeFileSync(join(dir, 'bank.csv'), 'unexpected bank data')
  symlinkSync(dir, join(base, 'link'), process.platform === 'win32' ? 'junction' : 'dir')
  for (const path of ['fixtures/bank.csv', 'link/bank.csv', '../main.mjs', '.lab/state', 'node_modules/file']) {
    assert.throws(() => source(base, path))
  }
  for (const data of ['file:' + '///private/export', '-----BEGIN ' + 'PRIVATE KEY-----',
    'Bearer ' + 'x'.repeat(32), 'C' + ':\\Users\\Example\\key', 'binary\0file']) {
    writeFileSync(join(base, 'README.md'), data)
    assert.throws(() => source(base, 'README.md'), /private paths/)
  }
})

test('source ZIP includes the public desk and only the reviewed capture and operator files', t => {
  const cwd = temporary(t)
  const result = spawnSync(process.execPath, [join(root, 'scripts/package.mjs'), '--out', 'source.zip'],
    { cwd, encoding: 'utf8', windowsHide: true, timeout: 240_000 })
  assert.equal(result.status, 0, result.stderr)
  const zip = readFileSync(join(cwd, 'source.zip'))
  const end = zip.length - 22
  const names = []
  for (let i = zip.readUInt32LE(end + 16); i < end;) {
    assert.equal(zip.readUInt32LE(i), 0x02014b50)
    const length = zip.readUInt16LE(i + 28)
    names.push(zip.toString('utf8', i + 46, i + 46 + length))
    i += 46 + length
  }
  assert.equal(names.length, new Set(names).size)
  for (const name of ['openclaw/plugin/calendar.mjs','office/backup.mjs','office/README.md','office/example.json','office/run.mjs','openclaw/plugin/office.mjs','reliability/day.mjs','office/sheets.mjs','benchmark/office.mjs','README.md', 'desk/index.html', 'benchmark/trial.mjs', 'benchmark/protected-results.json', 'desk/trace.js', 'reliability/shift.mjs', 'scripts/demo.mjs', 'judge/run.mjs']) {
    assert.ok(names.includes(name))
  }
  assert.deepEqual(names.filter(n => n.startsWith('submission/')),
    ['submission/operator-en.md', 'submission/operator-ko.md'])
  assert.deepEqual(names.filter(n => n.startsWith('evidence/') && n.endsWith('.json')),
    existsSync(join(root, 'evidence/status.json'))
      ? ['evidence/', 'evidence/recheck/'].flatMap(dir =>
          ['evidence','input','prepare','report','status','verify'].map(n => dir+n+'.json')).concat('evidence/agent.json').sort()
      : [])
  for (const path of names) {
    assert.doesNotMatch(path, /(?:^|\/)(?:\.[^/]+\/|node_modules\/|private\/|runs\/)|^\/|:|\\|\.(?:key|pem|env|log)$/i)
  }
})
