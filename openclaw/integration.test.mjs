import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import plugin from './plugin/index.mjs'
import { inspect, decide, start, publicView } from './plugin/workflow.mjs'

const root = resolve(import.meta.dirname, '..')
const lab = join(root, '.claw-lab')
const capture = process.env.BELLKEEPER_CAPTURE === '1'
const transcript = []

function cli(...args) {
  const result = spawnSync(process.execPath, ['openclaw/judge.mjs', '--offline', ...args],
    { cwd: root, windowsHide: true, encoding: 'utf8', timeout: 700000 })
  assert.ifError(result.error)
  assert.ok(result.stdout.trim(), result.stderr)
  const state = JSON.parse(result.stdout)
  transcript.push({ args, exit: result.status, stdout: state })
  if (capture) {
    mkdirSync(join(lab, 'captures'), { recursive: true })
    writeFileSync(join(lab, 'captures', 'cli.json'), JSON.stringify(transcript, null, 2) + '\n')
  }
  if (state.phase === 'held') assert.notEqual(result.status, 0)
  else assert.equal(result.status, 0, result.stderr)
  return state
}

test('actual OpenClaw CLI resumes a review packet, acknowledges delivery only, and rejects replay', () => {
  const run = cli('start', 'local')
  assert.deepEqual(run.history, ['preparing', 'running', 'verifying', 'awaiting-review'])
  assert.deepEqual(run.packet.denials, [])
  assert.match(run.scope, /UNPROTECTED/)
  assert.equal(run.packet.summary.matchedAmount, 700000)
  assert.equal(run.packet.reviews.length, 5)
  assert.equal(run.packet.summary.quarantinedNotes, 1)
  assert.deepEqual(cli('status', run.id), run)
  assert.throws(() => decide(run.id, 'wrong', 'approve'), /Wrong packet/)
  const done = cli('approve', run.id, run.receipt)
  assert.equal(done.phase, 'delivery-acknowledged')
  assert.deepEqual(done.packet, run.packet)
  assert.throws(() => decide(run.id, run.receipt, 'approve'), /No pending/)
})

test('report tamper blocks even a matching receipt in the real CLI', () => {
  const run = cli('start', 'local')
  assert.equal(run.phase, 'awaiting-review')
  appendFileSync(join(lab, 'runs', run.id, 'report.json'), ' ')
  const held = cli('approve', run.id, run.receipt)
  assert.equal(held.phase, 'held')
  assert.equal(held.failedStep, 'rechecking')
  assert.ok(!held.receipt)
  assert.throws(() => decide(run.id, run.receipt, 'approve'), /No pending/)
})

test('plugin chat and agent tools disclose only synthetic, read-only projections', async () => {
  const tools = {}
  let chat
  plugin.register({
    registerCli() {},
    registerTool(t) { tools[t.name] = t },
    registerCommand(c) { chat = c }
  })
  assert.deepEqual(Object.keys(tools).sort(), ['bellkeeper_brief','bellkeeper_calendar','bellkeeper_dispatch','bellkeeper_office','bellkeeper_office_brief','bellkeeper_reviews','bellkeeper_status'])
  assert.ok((await tools.bellkeeper_dispatch.execute('test',{permit:'not-valid'})).isError)
  assert.deepEqual(cli('office','date','lunar','2026-04-08'),{solar:'2026-05-24',lunar:'2026-04-08',leap:false})
  assert.equal((await tools.bellkeeper_calendar.execute('test',{date:'2025-06-01',basis:'leap'})).details.solar,'2025-07-25')
  assert.equal((await tools.bellkeeper_calendar.execute('test',{date:'2025-06-01',basis:'leap',person:'P0001'})).isError,true)
  assert.equal(chat.requireAuth, true)
  assert.ok(JSON.parse(chat.handler({ args: 'approve ../example' }).text).error)
  const run = start()
  assert.equal(run.phase, 'awaiting-review')
  for (const tool of [tools.bellkeeper_status,tools.bellkeeper_reviews]) {
    const { details } = await tool.execute('test', { id: run.id })
    assert.equal(details.phase, 'awaiting-review')
    assert.ok(!details.receipt && !details.input && !details.packet)
    assert.ok((await tool.execute('test', { id: '../..' })).details.error)
    assert.ok((await tool.execute('test', { id: [run.id] })).details.error)
  }
  const brief=(await tools.bellkeeper_brief.execute('test',{id:run.id,language:'ko'})).details
  assert.equal(brief.net,0)
  assert.equal(brief.bankOver,100000)
  assert.equal(brief.ledgerOver,100000)
  assert.equal(brief.eligible,1)
  assert.match(brief.headline,/상쇄/)
  assert.ok(!JSON.stringify(brief).includes(run.receipt))
  assert.ok(publicView({ ...run, source: 'inbox' }, true).error)
  assert.throws(() => inspect('../..'))
  assert.throws(() => start('--help'))
  assert.equal(decide(run.id, run.receipt, 'reject').phase, 'rejected')
  assert.throws(() => decide(run.id, run.receipt, 'approve'))
})

test('the actual CLI can request only one group and recheck it without returning the codes', () => {
  const parent = cli('start','local')
  const form = cli('request',parent.id,'E004')
  assert.equal(form.ticket,parent.id)
  assert.equal(form.evidenceHash,parent.evidenceHash)
  assert.deepEqual(form.bank,{B009:'',B010:''})
  assert.deepEqual(form.ledger,{L009:'',L010:''})
  const child = cli('recheck',parent.id,'E004')
  assert.equal(child.phase,'awaiting-review')
  assert.equal(child.packet.summary.matchedCount,2)
  assert.equal(child.packet.summary.reviewCount,0)
  assert.equal(child.packet.summary.matchedAmount,50000)
  assert.equal(child.origin.id,parent.id)
  assert.ok(!JSON.stringify(child).includes('SLIP-'))
  assert.ok(publicView(child,true).error)
  assert.deepEqual(cli('status',parent.id),parent)
  assert.equal(cli('reject',parent.id,parent.receipt).phase,'rejected')
  assert.equal(cli('approve',child.id,child.receipt).phase,'held')
})

test('real OpenShell worker returns both probe denials before and after human review', {
  skip: process.env.BELLKEEPER_TEST_OPENSHELL !== '1'
}, () => {
  const run = cli('start', 'openshell')
  assert.equal(run.phase, 'awaiting-review')
  assert.deepEqual(run.packet.denials, ['donor-read', 'ledger-write'])
  const child=cli('recheck',run.id,'E004')
  assert.equal(child.phase,'awaiting-review')
  assert.deepEqual(child.packet.denials,run.packet.denials)
  assert.equal(child.origin.evidenceHash,run.evidenceHash)
  assert.equal(child.input.bankCount+child.input.ledgerCount,4)
  assert.equal(cli('approve', run.id, run.receipt).phase, 'delivery-acknowledged')
  assert.equal(cli('approve', child.id, child.receipt).phase,'delivery-acknowledged')
})


test('office brief stays synthetic, bilingual and read-only across OpenClaw restarts', {skip:process.env.BELLKEEPER_TEST_OPENSHELL!=='1'}, async()=>{
  const run=cli('office','demo')
  assert.equal(run.phase,'awaiting-review')
  assert.equal(run.reuseBlocked,true)
  assert.equal(run.denials,24)
  const ko=cli('office','huddle',run.id,'ko')
  const en=cli('office','huddle',run.id,'en')
  assert.match(ko.lines.join(' '),/시간 중복 1건/)
  assert.match(en.lines.join(' '),/24 operations denied/)
  const tools={}
  let chat
  plugin.register({registerCli(){},registerTool(t){tools[t.name]=t},registerCommand(c){chat=c}})
  const view=tools.bellkeeper_office_brief
  const output=await view.execute('test',{id:run.id,language:'ko'})
  assert.deepEqual(output.details,ko)
  assert.equal((await chat.handler({args:'office '+run.id+' ko'})).text,ko.lines.join('\n'))
  for(const params of [{id:run.id,language:'fr'},{id:run.id,path:'x'},{id:[run.id]},{id:'../inbox'}]){
    assert.equal((await view.execute('test',params)).isError,true)
  }
  const current=cli('office','status',run.id)
  assert.ok(current.receipt&&!JSON.stringify(ko).includes(current.receipt))
  assert.equal(cli('office','reject',run.id,current.receipt).phase,'rejected')
  assert.equal((await chat.handler({args:'office '+run.id})).text,'No verified sample briefing available.')
})
