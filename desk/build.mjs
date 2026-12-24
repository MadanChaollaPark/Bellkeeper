import { readFile, writeFile } from 'node:fs/promises'
import { minimize, reconcile } from '../core/index.mjs'

const here = path => new URL(path, import.meta.url)
const read = path => readFile(here(path), 'utf8')
const input = minimize(await read('../fixtures/bank.csv'), await read('../fixtures/ledger.csv'))
const report = reconcile(input)
const sample = { input, report, evidence: null }

// This small offline distribution uses the exact same schema & reconciliation
// function as the worker. The CSV parser and original CSVs never enter the page.
const browserCore = (await read('../core/schema.mjs') + '\n' + await read('../core/index.mjs'))
  .replace(/^(?:import |export \{).*$/gm, '')
  .replace(/^export /gm, '')
if (/^\s*(?:import |export )/m.test(browserCore)) throw Error('Unexpected core module syntax')
const app = `(() => {
'use strict'
const calculate = (() => {
${browserCore}
return reconcile
})()
const sample = ${JSON.stringify(sample).replaceAll('<','\\u003c')}
const capture = null
${(await read('../openclaw/plugin/plan.mjs')).replace('export function reviewPlan','function reviewPlan')}
${await read('app.js')}
${await read('trace.js')}
${await read('review.js')}
load(capture?.packet || sample)
})()`
if (/<\/script/i.test(app)) throw Error('Unexpected script terminator')
const [style, bell] = await Promise.all([read('desk.css'), read('bell.svg')])
const html = (await read('template.html'))
  .replace('/*STYLE*/', () => ' \n' + style)
  .replace('<!--BELL-->', () => bell)
  .replace('/*SCRIPT*/', () => app)
await writeFile(here('index.html'), html)
console.log('Built desk/index.html from minimized fixtures')
