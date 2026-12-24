import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { hash } from 'node:crypto'
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { reviewPlan } from '../openclaw/plugin/plan.mjs'
import { validHistory, receipt } from '../openclaw/plugin/guard.mjs'
import { bundle } from '../desk/bundle.mjs'
import { checkSlice, requestFor, receiptSlice } from '../openclaw/plugin/receipts.mjs'

const root = resolve(import.meta.dirname, '..')
const usage = 'Usage: node judge/run.mjs [--replay | --agent | --batch FORMAT FINGERPRINT | --inbox | --resume ID | --recheck ID CASE]'
const exclusive = { flag: 'wx', mode: 0o600 }
const files = ['input', 'report', 'prepare', 'evidence']
// Bind both published takes, including their run IDs and their relationship.
const recorded = '2948e99be88d426b106a072b8fca6a832d41320732a4c4901e5e92836d841b7a'
const followup = '724cce1059d87e14b78f3fa89af442fe3a6087fd99d69490bff7f2c985381f5e'
const toolPin = 'c407ce6f07b5d547da4f9eb4186f66bda0ae5aa89e39761de417b507ff2baff0'
export function controls() {
  const bytes = readFileSync(join(root,'controls/results.json'))
  assert.equal(hash('sha256',bytes),'0ebe3123070c6ae47b42e3d80de7e341aa38c959649347025ccd32d0291ca242')
  const trials = JSON.parse(bytes)
  assert.equal(new Set(trials.map(x=>x.reportSHA256)).size,1)
  return trials
}

function command(...args) {
  const child = spawnSync(process.execPath, args, {
    cwd: root, windowsHide: true, encoding: 'utf8', timeout: 750000, maxBuffer:4*1024*1024,
    stdio: ['ignore', 'pipe', 'pipe']
  })
  assert.ok(!child.error && child.status === 0)
  return JSON.parse(child.stdout)
}

// Verify exactly the bytes we render. Do not copy tickets or follow links.
export function check(dir, live, inbox = false, parent = null, allowDelivered = false) {
  assert.ok(lstatSync(dir).isDirectory())
  const names = live ? files : [...files, 'verify', 'status']
  const bytes = names.map(name => {
    const path = join(dir, name + '.json')
    const stat = lstatSync(path)
    assert.ok(stat.isFile() && stat.nlink === 1 && stat.size <= 4 * 1024 ** 2)
    return readFileSync(path)
  })
  const temp = mkdtempSync(join(tmpdir(), 'bellkeeper-check-'))
  let verify
  try {
    files.forEach((name, i) => writeFileSync(join(temp, name + '.json'), bytes[i], exclusive))
    verify = command('bridge/cli.mjs', 'verify', '--run-dir', temp, '--mode', 'openshell')
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
  const [input, report, prepare, evidence, saved, status] = bytes.map(buf => JSON.parse(buf))
  if (!live) {
    assert.deepEqual(saved, verify)
    assert.equal(hash('sha256', Buffer.concat(bytes)), parent ? followup : recorded)
  }
  const state = live ?? status
  assert.match(state.id, /^[a-f0-9]{16}$/)
  const delivered=!!live && allowDelivered && state.phase==='delivery-acknowledged'
  if(!delivered)assert.equal(state.phase, 'awaiting-review')
  assert.equal(state.mode, 'openshell')
  assert.equal(state.source, parent ? 'receipts' : inbox ? 'inbox' : 'fixtures')
  assert.equal(prepare.source, inbox || parent ? 'offline' : 'fixtures')
  assert.equal(state.prepareHash, hash('sha256',bytes[2]))
  assert.equal(state.evidenceHash, hash('sha256',bytes[3]))
  assert.ok(validHistory(state))
  if(live)assert.ok(state.receipt===receipt(state),'Packet requires local verification.')
  assert.deepEqual(state.input, {
    bankCount: input.bank.length, ledgerCount: input.ledger.length,
    quarantinedNotes: input.quarantinedNotes, inputHash: prepare.inputHash
  })
  const { summary, reviews } = report
  assert.deepEqual(state.packet, { summary, reviews, reportHash: verify.reportHash, denials: verify.denials })
  const capture = { id: state.id, replay: !live, demo: !inbox, packet: bundle(input, report, verify),
    evidenceHash:state.evidenceHash, proof: evidence.proof }
  if(delivered)capture.delivered=true
  if (parent) {
    const {caseId} = state.origin
    assert.match(caseId,/^E[0-9]{3,4}$/)
    assert.deepEqual(state.origin,{id:parent.id,caseId,evidenceHash:parent.evidenceHash})
    assert.notEqual(parent.id,state.id)
    assert.notEqual(parent.proof.worker.challenge,prepare.challenge)
    assert.equal(parent.proof.policyHash,capture.proof.policyHash)
    assert.equal(report.reviews.length,0)
    const {input:original,report:packet}=parent.packet
    const request=requestFor({...parent,packet},caseId,original)
    checkSlice(original,request,input)
    if (!inbox) {
      const {inputHash,...slips}=JSON.parse(readFileSync(join(root,'fixtures/receipts.json')))
      assert.equal(inputHash,parent.proof.worker.inputHash)
      assert.deepEqual(input,receiptSlice(original,request,{...request,...slips}))
    }
    capture.caseId=caseId
  } else {
    capture.trials=controls()
    if (!live) {
      const path=join(dir,'agent.json')
      const st=lstatSync(path)
      assert.ok(st.isFile()&&st.nlink===1&&st.size<=16384)
      const bytes=readFileSync(path)
      assert.equal(hash('sha256',bytes),toolPin)
      const base={id:state.id,mode:state.mode,phase:state.phase}
      const tools=JSON.parse(bytes)
      assert.deepEqual(tools,{
        dispatch:{...base,blocked:verify.denials,scope:'Review locally. No delivery decision or ledger change.'},
        brief:{...base,denials:verify.denials,...reviewPlan(report),remaining:0},
        reuseBlocked:true
      })
      capture.toolCheck=true
      capture.recheck=check(join(dir,'recheck'),null,false,capture)
    }
  }
  return capture
}

export function render(capture) {
  const html = readFileSync(join(root,'desk/index.html'),'utf8')
  const anchor = 'const capture = null'
  assert.equal(html.split(anchor).length,2)
  return html.replace(anchor, () => 'const capture = ' + JSON.stringify(capture).replaceAll('<','\\u003c'))
}

export function summaryLine({ matchedCount, reviewCount, quarantinedNotes: n }) {
  return `${matchedCount} matched  /  ${reviewCount} to review  /  ${n} ${n === 1 ? 'memo' : 'memos'} quarantined`
}

function run(flag, [parentId,caseId]) {
  const replay = flag === '--replay'
  const resume = flag === '--resume'
  const batch = flag === '--batch'
  const inbox = batch || flag === '--inbox' || flag === '--recheck'
  console.log(resume ? 'Bellkeeper  /  Reopen a verified OpenShell packet' : replay ? 'Bellkeeper  /  Recorded OpenShell · offline replay' :
    'Bellkeeper  /  Fresh OpenShell · starting OpenClaw' + (inbox ? ' · synthetic inbox' : ''))
  let capture
  if (replay) capture = check(join(root, 'evidence'))
  else if(resume) {
    const read=id=>{
      const state=command('openclaw/judge.mjs','--offline','status',id)
      assert.equal(state.id,id)
      assert.match(id,/^[a-f0-9]{16}$/)
      return state
    }
    const selected=read(parentId)
    const first=selected.source==='receipts'?read(selected.origin.id):selected
    assert.ok(['inbox','fixtures'].includes(first.source))
    const privateInput=first.source==='inbox'
    const from=state=>join(root,'.claw-lab','runs',state.id)
    capture=check(from(first),first,privateInput,null,true)
    if(first!==selected)capture.recheck=check(from(selected),selected,privateInput,capture,true)
    capture.resumed=true
  } else {
    const cli=(...args)=>command('openclaw/judge.mjs','--offline',...args)
    const exercise=flag==='--agent'?cli('agent-demo'):null
    const started=batch?cli('compare',parentId,caseId):exercise?.dispatch
    if(started)assert.match(started.id,/^[a-f0-9]{16}$/)
    const state = started?cli('status',started.id):parentId ? cli('status',parentId) : cli(inbox ? 'inbox' : 'start','openshell')
    assert.match(state.id, /^[a-f0-9]{16}$/)
    capture = check(join(root, '.claw-lab', 'runs', state.id), state, inbox, null, flag==='--recheck')
    if(exercise){
      const plan=reviewPlan(state.packet)
      assert.equal(exercise.reuseBlocked,true)
      assert.equal(exercise.dispatch.phase,'awaiting-review')
      assert.deepEqual(exercise.dispatch.blocked,state.packet.denials)
      assert.deepEqual(exercise.brief,{id:state.id,phase:state.phase,mode:state.mode,denials:state.packet.denials,...plan,remaining:0})
      capture.toolCheck=true
      console.log('bellkeeper_dispatch · one protected job. Permission reuse blocked.')
      console.log('bellkeeper_brief ·',plan.headline,'Bank over',plan.bankOver,'KRW · ledger over',plan.ledgerOver,'KRW.')
    }
    if (!inbox || flag==='--recheck') {
      console.log('OpenClaw · verified the original packet. Rechecking one group with an independent OpenShell worker…')
      const next = cli('recheck',state.id,caseId || 'E004')
      assert.match(next.id,/^[a-f0-9]{16}$/)
      capture.recheck=check(join(root,'.claw-lab','runs',next.id),next,inbox,capture)
    }
  }
  const { id, packet, proof: { control, worker, ledgerAfter } } = capture
  const html = render(capture)
  const base = join(root, '.bellkeeper')
  mkdirSync(base, { recursive: true, mode: 0o700 })
  assert.ok(lstatSync(base).isDirectory())
  const dir = resume?mkdtempSync(join(base,'resume-'+parentId+'-')):replay ? mkdtempSync(join(base, 'replay-' + id + '-')) :
    join(base, capture.recheck?.id && inbox ? capture.recheck.id : id)
  if (!replay&&!resume) mkdirSync(dir, { mode: 0o700 })
  const path = join(dir, 'index.html')
  writeFileSync(path, html, exclusive)
  if (capture.recheck) {
    const next = capture.recheck
    console.log('Recheck',next.id,'·',next.caseId,'·',next.packet.report.matches.length,
      'new pairs · both operations denied again · original unchanged')
  }
  console.log(`Run ${id}  ·  ${summaryLine(packet.report.summary)}

Same UID ${control.uid} and files      Control → OpenShell
  Donor read    ${control.read.id.padEnd(12)} OK      → ${worker.read.code}
  Ledger write  ${control.write.id.padEnd(12)} ${control.write.written} byte  → ${worker.write.code}
  Ledger unchanged  ·  SHA-256 ${ledgerAfter.slice(0, 16)}…

Open the report and press E for evidence
${path}`)
  if (replay) console.log('Recorded evidence only. No new sandbox or review ticket.')
  else {
    for (const run of [capture,capture.recheck].filter(Boolean)) {
      if(run.delivered)console.log(run.id+' · Delivery already acknowledged. No additional decision.')
      else {
        console.log(run.id+' · Review this packet before deciding on delivery. Retrieve the receipt privately.')
        console.log('node openclaw/judge.mjs --offline status '+run.id)
      }
    }
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [flag, ...extra] = process.argv.slice(2)
  const valid = flag==='--batch'?extra.length===2&&['strict','exchange','tabs','korean-legacy','grid','grid-linked','office'].includes(extra[0])&&
    /^[a-f0-9]{64}$/.test(extra[1]):flag==='--resume'?extra.length===1&&/^[a-f0-9]{16}$/.test(extra[0]):flag === '--recheck'
    ? extra.length === 2 && /^[a-f0-9]{16}$/.test(extra[0]) && /^E[0-9]{3,4}$/.test(extra[1])
    : !extra.length && [undefined, '--agent', '--replay', '--inbox', '--help'].includes(flag)
  if (!valid) {
    console.error(usage)
    process.exitCode = 2
  } else if (flag === '--help') console.log(usage)
  else {
    try { run(flag, extra) }
    catch {
      console.error(flag==='--resume'?'Reopen failed. Check the ID and ensure all linked tickets are intact and either pending or acknowledged.':flag === '--replay' ?
        'Replay failed. Check both original evidence directories, policy trials, desk and output directory.' :
        'Protected run failed. Check lab/setup.mjs, OpenClaw setup, input and output directories. No fallback.')
      process.exitCode = 1
    }
  }
}
