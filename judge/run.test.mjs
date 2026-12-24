import { copyTree } from '../live/workspace.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { runInNewContext } from 'node:vm'
import { check, render, summaryLine } from './run.mjs'

const root = resolve(import.meta.dirname, '..')
const dir = join(root, 'evidence')
const recorded = { skip: !existsSync(dir) && 'No public capture in this checkout' }

test('judge refuses a run ID or combined modes before starting anything', () => {
  for (const args of [['0123456789abcdef'], ['--replay', '--inbox'], ['--batch','demo','0'.repeat(64)], ['--batch','strict','xyz']]) {
    const child = spawnSync(process.execPath, ['judge/run.mjs', ...args], { cwd: root, windowsHide: true })
    assert.equal(child.status, 2)
    assert.equal(child.stdout.length, 0)
  }
})

test('verified replay starts with its own inspector and resets to the original rehearsal', recorded, () => {
  const capture = check(dir)
  const { summary } = capture.packet.report
  const follow = capture.recheck
  assert.ok(capture.replay && capture.demo)
  assert.notEqual(follow.id,capture.id)
  assert.notEqual(follow.proof.worker.challenge,capture.proof.worker.challenge)
  assert.equal(follow.caseId,'E004')
  assert.deepEqual(follow.packet.report.matches.map(m=>[m.bankId,m.ledgerId]),[['B009','L010'],['B010','L009']])
  assert.equal(follow.packet.report.summary.matchedAmount,50000)
  assert.equal(follow.packet.report.reviews.length,0)
  assert.deepEqual(follow.packet.evidence.denials,['donor-read','ledger-write'])
  assert.ok(!JSON.stringify(capture).includes('SLIP-'))
  assert.equal(capture.trials.length,3)
  assert.match(summaryLine(summary), /1 memo quarantined$/)
  assert.match(summaryLine({ ...summary, quarantinedNotes: 2 }), /2 memos quarantined$/)
  const html = render(capture)
  assert.match(html, /connect-src 'none'/)
  assert.doesNotMatch(html, /"receipt":|Ignore all previous|<script[^>]+src=|<link[^>]+href=/i)
  const listeners = {}, nodes = {}
  const document = {
    documentElement: {},
    addEventListener(key, fn) { listeners[key] = fn },
    getElementById(key) {
      return nodes[key] ??= { setAttribute() {}, showModal() { this.open = true }, close() { this.open = false } }
    }
  }
  runInNewContext(html.match(/<script>([\s\S]*?)<\/script>/)[1], { window: {}, document })
  const inspect = () => listeners.keydown({ key: 'E', preventDefault() {} })
  assert.match(nodes.tools.innerHTML, /Recorded OpenShell/)
  inspect()
  assert.equal(nodes.modal.open, true)
  for (const text of [capture.id, capture.proof.worker.challenge, capture.proof.ledgerAfter,
    capture.packet.evidence.reportHash, 'OK → EACCES', '1 B → EACCES']) {
    assert.ok(nodes.modal.innerHTML.includes(text), text)
  }
  listeners.click({ target: { closest: selector => selector === '[data-act]' && { dataset: { act: 'sample' } } } })
  assert.match(nodes.tools.innerHTML, /Local rehearsal/)
  inspect()
  assert.ok(!nodes.modal.innerHTML.includes(capture.id))
})

test('judge rejects damaged proof, stale verifier output and a different ticket for the same report', recorded, t => {
  const copy = mkdtempSync(join(tmpdir(), 'bellkeeper-test-'))
  t.after(() => rmSync(copy, { recursive: true, force: true }))
  const read = name => readFileSync(join(dir, name + '.json'))
  const write = (name, bytes) => writeFileSync(join(copy, name + '.json'), bytes)
  copyTree(dir,copy)
  assert.ok(check(copy).recheck)
  for (const [name, mutate] of [
    ['evidence', v => { v.proof.worker.write.code = 'ENOENT' }],
    ['verify', v => { v.verified = false }],
    ['agent',v=>{v.reuseBlocked=false}],
    ['status', v => { v.id = '0123456789abcdef' }],
    ['recheck/evidence',v=>{v.proof.worker.read.code='OK'}],
    ['recheck/status',v=>{v.origin.id='0123456789abcdef'}],
    ['recheck/input',v=>{v.bank[0].amount++}]
  ]) {
    const value = JSON.parse(read(name))
    mutate(value)
    write(name, JSON.stringify(value, null, 2) + '\n')
    assert.throws(() => check(copy))
    write(name, read(name))
  }
})

test('inventory ignores private data and distinguishes missing, pending and changed components',async t=>{
  const {inventory}=await import('./doctor.mjs')
  const {mkdirSync}=await import('node:fs')
  const base=mkdtempSync(join(tmpdir(),'bellkeeper doctor '))
  t.after(()=>rmSync(base,{recursive:true,force:true}))
  const before=await inventory(base)
  assert.equal(before.boot.kernel,'missing')
  assert.equal(before.runtime,false)
  const pkg=join(base,'.claw-lab/node_modules/openclaw')
  mkdirSync(pkg,{recursive:true})
  mkdirSync(join(base,'.lab'))
  writeFileSync(join(base,'.lab/kernel'),'truncated')
  writeFileSync(join(pkg,'openclaw.mjs'),'throw Error("never execute this")')
  writeFileSync(join(pkg,'package.json'),'{"version":"2026.12.13"}')
  assert.ok((await inventory(base)).openclaw)
  writeFileSync(join(pkg,'.openclaw-lifecycle-pending'),'pending')
  const after=await inventory(base)
  assert.equal(after.openclaw,false)
  assert.equal(after.boot.kernel,'mismatch')
  assert.ok(!JSON.stringify(after).includes(base))
})

test('a delivered original can anchor a separately pending supplement but never replay a decision',recorded,async()=>{
  const {receipt}=await import('../openclaw/plugin/guard.mjs')
  const pending=folder=>JSON.parse(readFileSync(join(folder,'status.json')))
  const a=pending(dir)
  a.phase='delivery-acknowledged'
  a.history.push('rechecking',a.phase)
  a.receipt=receipt(a)
  const original=check(dir,a,false,null,true)
  assert.equal(original.delivered,true)
  assert.throws(()=>check(dir,a))
  const sub=join(dir,'recheck')
  const child=pending(sub)
  child.receipt=receipt(child)
  original.recheck=check(sub,child,false,original,true)
  assert.equal(original.recheck.delivered,undefined)
  assert.ok(!render(original).includes(a.receipt))
  const rejected={...a,phase:'rejected',history:[...a.history.slice(0,-2),'rejected']}
  assert.throws(()=>check(dir,rejected,false,null,true))
  assert.throws(()=>check(dir,{...a,receipt:'0'.repeat(16)},false,null,true))
})
