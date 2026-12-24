import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Script } from 'node:vm'
import { minimize, reconcile } from '../core/index.mjs'

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8').replaceAll('\r\n','\n')

test('offline desk embeds the minimized fixture and current report, without runtime claims', () => {
  const html = read('index.html')
  const input = minimize(read('../fixtures/bank.csv'),read('../fixtures/ledger.csv'))
  const report = reconcile(input)
  const sample = JSON.parse(html.match(/^const sample = (.*)$/m)[1])
  assert.deepEqual(sample, { input, report, evidence:null })
  assert.doesNotMatch(html, /가상신도|TX-[0-9]{6}|Ignore all previous|<script[^>]+src=|<link[^>]+href=/i)
  assert.match(html, /connect-src 'none'/)
  for (const file of ['bell.svg','app.js','trace.js','desk.css']) {
    assert.ok(html.includes(read(file).trim()), 'Rebuild desk after editing ' + file)
  }
  new Script(html.match(/<script>([\s\S]*?)<\/script>/)[1])
})
