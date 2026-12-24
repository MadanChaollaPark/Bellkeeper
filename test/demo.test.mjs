import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { root } from '../scripts/common.mjs'
import { sampleInput } from '../scripts/packet.mjs'
import { reconcile } from '../core/index.mjs'

function cli(cwd, name, ...args) {
  const result = spawnSync(process.execPath, [join(root, 'scripts', name + '.mjs'), ...args], {
    cwd, encoding: 'utf8', windowsHide: true, timeout: 60_000,
  })
  assert.ifError(result.error)
  return result
}

function temporary(t) {
  const dir = mkdtempSync(join(tmpdir(), 'bellkeeper judge '))
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 3 }))
  return dir
}

test('published benchmark matches the offline synthetic trial', () => {
  const result = cli(root, '../benchmark/trial')
  assert.equal(result.status, 0, result.stderr)
  assert.deepEqual(JSON.parse(result.stdout), JSON.parse(readFileSync(join(root, 'benchmark/metrics.json'))))
})

test('export by workflow ID rechecks the report, respects rejection and leaves tickets private', async t => {
  // Exercise the plugin workflow directly in a disposable copy. This does not
  // load the external CLI, install dependencies or touch the operator’s tickets.
  const cwd = temporary(t)
  const files = {
    scripts: ['common.mjs', 'packet.mjs', 'export.mjs', 'archive.mjs'],
    core: ['index.mjs', 'schema.mjs', 'minimize.mjs'],
    fixtures: ['bank.csv', 'ledger.csv'],
    adapter: ['import.mjs', 'example.tsv', 'crosswalk.tsv'],
    bridge: ['backend.mjs', 'cli.mjs', 'guest.mjs', 'control.mjs', 'policy.rego', 'policy.yaml', 'probe.mjs', 'worker.mjs'],
    desk: ['bundle.mjs'],
    'openclaw/plugin': ['workflow.mjs','receipts.mjs','guard.mjs'],
  }
  for (const [dir, names] of Object.entries(files)) {
    mkdirSync(join(cwd, dir), { recursive: true })
    for (const name of names) copyFileSync(join(root, dir, name), join(cwd, dir, name))
  }
  const workflow = await import(pathToFileURL(join(cwd, 'openclaw/plugin/workflow.mjs')))
  const state = workflow.start('local')
  assert.equal(state.phase, 'awaiting-review')
  function exportRun(file) {
    return spawnSync(process.execPath, ['scripts/export.mjs', '--id', state.id, '--out', file], {
      cwd, encoding: 'utf8', windowsHide: true, timeout: 60_000,
    })
  }
  const exported = exportRun('bundle.json')
  assert.equal(exported.status, 0, exported.stderr)
  const packet = JSON.parse(readFileSync(join(cwd, 'bundle.json')))
  assert.deepEqual(Object.keys(packet).sort(), ['evidence', 'input', 'report'])
  assert.equal(packet.evidence.reportHash, state.packet.reportHash)
  assert.deepEqual(workflow.inspect(state.id), state)
  workflow.decide(state.id, state.receipt, 'reject')
  assert.equal(exportRun('rejected.json').status, 1)
  assert.equal(existsSync(join(cwd, 'rejected.json')), false)
})

test('offline rehearsal, deterministic crosswalk and minimized Desk export from another cwd', t => {
  const cwd = temporary(t)
  const run = join(cwd, 'first run')
  const args = ['--run-dir', run]
  const demo = cli(cwd, 'demo', ...args)
  assert.equal(demo.status, 0, demo.stderr)
  assert.match(demo.stdout, /LOCAL.*No isolation evidence/)
  assert.doesNotMatch(demo.stdout, /OpenShell|OpenClaw/i)
  assert.ok(existsSync(join(root, 'desk/index.html')))
  const text = readFileSync(join(run, 'bundle.json'), 'utf8')
  const input = sampleInput()
  const report = reconcile(input)
  const reportHash = createHash('sha256').update(readFileSync(join(run, 'report.json'))).digest('hex')
  assert.deepEqual(JSON.parse(text), {
    input, report, evidence: { verified: true, mode: 'local', reportHash, denials: [] },
  })
  assert.doesNotMatch(text, /가상신도|donor roster|TX-|challenge|proof|ticket|[a-z]:\\\\/i)
  assert.equal(cli(cwd, 'demo', ...args).status, 1)
  writeFileSync(join(run, 'private.txt'), 'never include this')
  const out = join(cwd, 'export.json')
  const command = [...args, '--mode', 'local', '--out', out]
  const exported = cli(cwd, 'export', ...command)
  assert.equal(exported.status, 0, exported.stderr)
  assert.equal(readFileSync(out, 'utf8'), text)
  writeFileSync(out, 'preserve this')
  assert.equal(cli(cwd, 'export', ...command).status, 1)
  assert.equal(readFileSync(out, 'utf8'), 'preserve this')
  const rejected = join(cwd, 'rejected.json')
  const reject = mode => {
    const result = cli(cwd, 'export', ...args, '--mode', mode, '--out', rejected)
    assert.equal(result.status, 1)
    assert.doesNotMatch(result.stderr + result.stdout, /RAW_SENTINEL/)
    assert.equal(existsSync(rejected), false)
  }
  reject('openshell')
  for (const name of ['input', 'report', 'evidence']) {
    const file = join(run, name + '.json')
    const bytes = readFileSync(file)
    writeFileSync(file, JSON.stringify({ ...JSON.parse(bytes), extra: 'RAW_SENTINEL' }, null, 2) + '\n')
    reject('local')
    writeFileSync(file, bytes)
  }
})

test('ambiguous flags, unsupported modes and invalid run IDs fail before starting a run', t => {
  const cwd = temporary(t)
  for (const args of [['--mode', 'local', '--mode', 'local'], ['--mode', 'other'], ['--unknown']]) {
    const result = cli(cwd, 'demo', '--run-dir', 'unused', ...args)
    assert.equal(result.status, 1)
    assert.match(result.stderr, /Usage/)
  }
  assert.equal(existsSync(join(cwd, 'unused')), false)
  assert.equal(cli(cwd, 'export', '--id', '../anything', '--out', 'unused').status, 1)
  assert.equal(existsSync(join(cwd, 'unused')), false)
})
