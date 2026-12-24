import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { minimize, reconcile } from './index.mjs'

const worker = fileURLToPath(new URL('./worker.mjs', import.meta.url))
const csv = name => readFileSync(new URL('../fixtures/' + name + '.csv', import.meta.url), 'utf8')
const input = minimize(csv('bank'), csv('ledger'))
const json = JSON.stringify(input)

function workspace(t) {
  const dir = mkdtempSync(fileURLToPath(new URL('./test-', import.meta.url)))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const source = join(dir, 'safe input.json')
  const target = join(dir, 'report.json')
  const run = () => spawnSync(process.execPath, [worker, source, target], {
    encoding: 'utf8', windowsHide: true, timeout: 30000,
  })
  return { source, target, run }
}

test('worker produces the exact local review packet, leaves input intact and refuses to overwrite', t => {
  const { source, target, run } = workspace(t)
  writeFileSync(source, json)
  const result = run()
  assert.equal(result.status, 0, result.stderr)
  assert.equal(result.stdout + result.stderr, '')
  assert.deepEqual(JSON.parse(readFileSync(target, 'utf8')), reconcile(input))
  assert.equal(readFileSync(source, 'utf8'), json)
  writeFileSync(target, 'existing')
  assert.equal(run().status, 1)
  assert.equal(readFileSync(target, 'utf8'), 'existing')
})

test('worker rejects unsafe JSON, duplicate keys and rounded amounts without a report or data in errors', t => {
  const { source, target, run } = workspace(t)
  for (const bad of [
    '{"SECRET":', json.replace('"B001"', '"B001","memo":"SECRET"'),
    json.replace('"B001"', '"SECRET","id":"B001"'),
    json.replace('50000', '50000.0000000000000001'),
    Buffer.concat([Buffer.from('{"SECRET":"'), Buffer.from([0xff]), Buffer.from('"}')]),
  ]) {
    writeFileSync(source, bad)
    const result = run()
    assert.equal(result.status, 1, result.stderr)
    assert.equal(result.stdout, '')
    assert.doesNotMatch(result.stderr, /SECRET|B001|safe input\.json/)
    assert.equal(existsSync(target), false)
  }
})
