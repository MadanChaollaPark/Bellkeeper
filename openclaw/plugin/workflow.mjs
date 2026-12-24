import { spawnSync } from 'node:child_process'
import { randomBytes, createHash } from 'node:crypto'
import { requestFor, receiptSlice, checkSlice } from './receipts.mjs'
import { isId, isCase, exclusive, directory, validHistory, receipt } from './guard.mjs'
import { lstatSync, readdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs'
import { join, resolve } from 'node:path'

// OpenClaw can stage plugins under its state dir before loading them.
// Only the trusted CLI supplies this location, never a command argument.
const root = process.env.BELLKEEPER_ROOT ?? resolve(import.meta.dirname, '../..')
const lab = join(root, '.claw-lab')
const tickets = join(lab, 'tickets')
const runDir = id => join(lab, 'runs', id)
const ticket = id => join(tickets, id + '.json')
const sha = value => createHash('sha256').update(value).digest('hex')
const hash = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
const count = n => Number.isSafeInteger(n) && n >= 0
function check(ok) {
  if (!ok) throw new Error('Invalid reconciliation evidence')
}

function raw(path, max = 128 * 1024 ** 2) {
  const st = lstatSync(path)
  check(st.isFile() && st.nlink === 1 && st.size <= max)
  return readFileSync(path)
}
const runBytes = (state, name) => {
  directory(join(lab,'runs'))
  return raw(join(directory(runDir(state.id)),name+'.json'))
}

function call(step, { id, mode, source }, slice) {
  if (!slice && source==='inbox' && step==='prepare') directory(join(lab,'inbox'))
  const files = slice ? [source==='inbox'?'--snapshot':'--slice'] : source === 'inbox' && step === 'prepare' ? [
    '--bank', join(lab, 'inbox', 'bank.csv'), '--ledger', join(lab, 'inbox', 'ledger.csv')
  ] : []
  const result = spawnSync(process.execPath, [
    'bridge/cli.mjs', step, '--run-dir', runDir(id), '--mode', mode, ...files
  ], { cwd: root, input: slice ? JSON.stringify(slice) : undefined, encoding: 'utf8', timeout: 600000, maxBuffer: 16 * 1024 * 1024, windowsHide: true })
  // Never forward raw stderr or an error payload to the agent.
  check(!result.error && result.status === 0)
  return JSON.parse(result.stdout)
}

function verify(state) {
  const evidenceHash = sha(runBytes(state, 'evidence'))
  check(state.evidenceHash === evidenceHash)
  const preparation = runBytes(state, 'prepare')
  check(sha(preparation) === state.prepareHash)
  const binding = JSON.parse(preparation)
  check(binding.inputHash === state.input.inputHash && binding.mode === state.mode)
  check(binding.source === (state.source === 'fixtures' ? 'fixtures' : 'offline'))
  const { verified, mode, reportHash, denials } = call('verify', state)
  check(verified === true && mode === state.mode && hash(reportHash))
  check(Array.isArray(denials))
  if (mode === 'local') check(denials.length === 0)
  else check(mode === 'openshell' && denials.length === 2 &&
    denials.includes('donor-read') && denials.includes('ledger-write'))
  check(sha(runBytes(state,'evidence')) === evidenceHash)
  const bytes = runBytes(state, 'report')
  check(sha(bytes) === reportHash)
  const input = runBytes(state, 'input')
  check(sha(input) === state.input.inputHash)
  check(sha(runBytes(state,'prepare'))===state.prepareHash)
  const data=JSON.parse(input)
  check(data.bank.length===state.input.bankCount && data.ledger.length===state.input.ledgerCount &&
    data.quarantinedNotes===state.input.quarantinedNotes)
  return { reportHash, denials, report: JSON.parse(bytes), input:data }
}

// Bind what the human sees to the report that the bridge independently checked.
function packet(state, report, evidence) {
  const { summary, matches, reviews } = report
  check(JSON.stringify(evidence.report) === JSON.stringify(report))
  check(Array.isArray(matches) && Array.isArray(reviews))
  check(matches.length === summary.matchedCount && reviews.length === summary.reviewCount)
  check(summary.quarantinedNotes === state.input.quarantinedNotes)
  check(matches.every(row => count(row.amount)) &&
    matches.reduce((n, row) => n + row.amount, 0) === summary.matchedAmount)
  check(new Set(reviews.map(row => row.id)).size === reviews.length)
  for (const side of ['bank', 'ledger']) {
    const ids = matches.map(row => row[side + 'Id']).concat(reviews.flatMap(row => row[side + 'Ids']))
    check(ids.length === state.input[side + 'Count'] && new Set(ids).size === ids.length)
    check(reviews.every(row => count(row[side + 'Amount']) && row.reason && row.action))
    check(reviews.reduce((n, row) => n + row[side + 'Amount'], summary.matchedAmount) === summary[side + 'Total'])
  }
  return { summary, reviews, reportHash: evidence.reportHash, denials: evidence.denials }
}

function save(state, phase) {
  state.phase = phase
  state.history.push(phase)
  check(validHistory(state))
  const dest = ticket(state.id)
  const tmp = dest + '.' + randomBytes(8).toString('hex')
  writeFileSync(tmp, JSON.stringify(state) + '\n', { flag: 'wx', mode: 0o600, flush: true })
  renameSync(tmp, dest)
  return state
}

function hold(state) {
  state.failedStep = state.phase
  delete state.receipt
  return save(state, 'held')
}

export function start(mode = 'local', source = 'fixtures') {
  check(['fixtures','inbox'].includes(source))
  return launch(mode, source)
}

export function protectedSnapshot(input) {
  check(input && input.bank?.length+input.ledger?.length>0)
  return launch('openshell','inbox',undefined,input)
}

function launch(mode, source, origin, subset) {
  if (!['local', 'openshell'].includes(mode)) throw new Error('Choose local or openshell.')
  directory(lab,true)
  directory(tickets,true)
  directory(join(lab,'runs'),true)
  const state = {
    id: randomBytes(8).toString('hex'), mode, source, history: [],
    scope: mode === 'local' ? 'UNPROTECTED rehearsal. No isolation evidence.' : 'OpenShell requested. Check probe results.',
    decisionScope: 'Packet delivery only. Exceptions stay open. No posting.'
  }
  if (origin) state.origin = origin
  const perform=()=>execute(state,subset)
  return origin ? perform() : exclusive(lab,state.id,perform)
}

function execute(state,subset) {
  check(!lstatSync(ticket(state.id),{throwIfNoEntry:false}))
  save(state, 'preparing')
  try {
    const { bankCount, ledgerCount, quarantinedNotes, inputHash } = call('prepare', state, subset)
    check([bankCount, ledgerCount, quarantinedNotes].every(count) && hash(inputHash))
    state.prepareHash = sha(runBytes(state,'prepare'))
    if (subset) check(inputHash === sha(JSON.stringify(subset,null,2) + '\n'))
    state.input = { bankCount, ledgerCount, quarantinedNotes, inputHash }
    save(state, 'running')
    const report = call('run', state)
    state.evidenceHash = sha(runBytes(state,'evidence'))
    save(state, 'verifying')
    state.packet = packet(state, report, verify(state))
    if (state.origin) checkParent(state, subset)
    state.receipt = receipt(state)
    return save(state, 'awaiting-review')
  } catch { return hold(state) }
}

export function inspect(id) {
  if (!isId(id)) throw new Error('Invalid run ID.')
  try {
    directory(lab)
    directory(tickets)
    const state = JSON.parse(raw(ticket(id)))
    check(state.id === id && validHistory(state))
    check(['fixtures','inbox','receipts'].includes(state.source) && ['local','openshell'].includes(state.mode))
    if(state.source==='receipts') {
      check(isId(state.origin?.id) && state.origin.id!==id && isCase(state.origin.caseId) && hash(state.origin.evidenceHash))
    } else check(!Object.hasOwn(state,'origin'))
    return state
  } catch { throw new Error('Unknown or unreadable run.') }
}

function verifyPacket(state) {
  check(state.receipt === receipt(state))
  const evidence = verify(state)
  const current = packet(state, evidence.report, evidence)
  check(JSON.stringify(state.packet) === JSON.stringify(current))
  return evidence.input
}

// Recheck the original ticket before disclosing a subset or accepting its result.
export function verifiedTicket(id) {
  const state = inspect(id)
  check(['awaiting-review','delivery-acknowledged'].includes(state.phase))
  check(['inbox','fixtures'].includes(state.source))
  return { state, input: verifyPacket(state) }
}

function checkParent(child, subset) {
  const { id, caseId, evidenceHash } = child.origin
  const { state, input } = verifiedTicket(id)
  check(state.evidenceHash === evidenceHash && child.mode === state.mode)
  check(child.evidenceHash !== evidenceHash && child.packet.summary.reviewCount === 0)
  checkSlice(input, requestFor(state, caseId, input), subset)
}

export function followUp(id,caseId,run=false) {
  if(!isId(id)||!isCase(caseId)) throw Error('Invalid run or case ID.')
  return exclusive(lab,id,()=>followLocked(id,caseId,run))
}

function followLocked(id, caseId, run) {
  try {
    const { state, input } = verifiedTicket(id)
    const request = requestFor(state, caseId, input)
    if (!run) return request
    let supplied
    if (state.source === 'fixtures') {
      const { inputHash, ...slips } = JSON.parse(raw(join(root,'fixtures','receipts.json'),8192))
      check(inputHash === state.input.inputHash)
      supplied = { ticket:id, evidenceHash:state.evidenceHash, ...slips }
    } else {
      const dir = join(lab, 'receipts')
      check(lstatSync(dir).isDirectory())
      const text = raw(join(dir, id + '-' + caseId + '.json'), 8192).toString('utf8').replace(/^\uFEFF/,'')
      let keys = 0
      supplied = JSON.parse(text, (_,v) => {
        if (v && typeof v === 'object') keys += Object.keys(v).length
        return v
      })
      // Valid values are simple IDs without colons. Reject duplicate keys.
      check(text.split(':').length === keys + 1)
    }
    const subset = receiptSlice(input, request, supplied)
    return launch(state.mode,'receipts',{ id, caseId, evidenceHash:state.evidenceHash },subset)
  } catch {
    throw new Error('Receipt check stopped. Check the original packet, eligible case and complete paired slip references.')
  }
}

function locked(id,action) {
  const family=inspect(id).origin?.id??id
  return exclusive(lab,family,()=>{
    const current=inspect(id)
    check((current.origin?.id??id)===family)
    return action(current)
  })
}

function revalidate(state) {
  const input=verifyPacket(state)
  if(state.source==='receipts') checkParent(state,input)
  return input
}

export function decide(id,token,decision) {
  return locked(id,state=>{
    if (state.phase !== 'awaiting-review') throw new Error('No pending decision for this run.')
    if (!isId(token) || state.receipt !== token) throw new Error('Wrong packet receipt.')
    if (decision === 'reject') return save(state,'rejected')
    if (decision !== 'approve') throw new Error('Invalid decision.')
    save(state,'rechecking')
    try {
      revalidate(state)
      if(state.origin) reserveCase(state)
    } catch { return hold(state) }
    return save(state,'delivery-acknowledged')
  })
}

// Two different slip forms can both produce balanced pairs. Do not let two
// supplements for the same original case both be acknowledged.
function reserveCase(state) {
  const {id,caseId}=state.origin
  const dir=directory(join(lab,'accepted'),true)
  const file=join(dir,id+'-'+caseId+'.json')
  const record=JSON.stringify({child:state.id,evidence:state.evidenceHash})+'\n'
  if(lstatSync(file,{throwIfNoEntry:false})) check(raw(file,256).toString()===record)
  else writeFileSync(file,record,{flag:'wx',mode:0o600,flush:true})
}

// Recovery is explicit. Never infer a decision from the presence of a report.
export function recover(id) {
  return locked(id,state=>{
    if(['preparing','running'].includes(state.phase)) return hold(state)
    if(!['verifying','rechecking'].includes(state.phase)) throw Error('No interrupted review to recover.')
    try {
      if(state.phase==='rechecking') {
        revalidate(state)
        state.recoveries=(state.recoveries??0)+1
      } else {
        const evidence=verify(state)
        state.packet=packet(state,evidence.report,evidence)
        if(state.origin) checkParent(state,evidence.input)
      }
      state.receipt=receipt(state)
    } catch {return hold(state)}
    return save(state,'awaiting-review')
  })
}

export function listTickets(filter='pending',cursor) {
  const filters={
    pending:['awaiting-review'],interrupted:['preparing','running','verifying','rechecking'],
    held:['held'],closed:['rejected','delivery-acknowledged'],all:null
  }
  if(!Object.hasOwn(filters,filter)||(cursor!==undefined&&!isId(cursor))) throw Error('Expected pending, interrupted, held, closed or all and an optional cursor.')
  const items=[]
  let unreadable=0
  const result={filter,items,unreadable,next:null}
  if(!lstatSync(tickets,{throwIfNoEntry:false}))return result
  directory(lab)
  for(const file of readdirSync(directory(tickets)).sort()) {
    if(!/^[a-f0-9]{16}\.json$/.test(file))continue
    const id=file.slice(0,16)
    if(cursor && id<=cursor)continue
    let state
    try {state=inspect(id)}catch{unreadable++;continue}
    if(filters[filter]&&!filters[filter].includes(state.phase))continue
    if(items.length===50){result.next=items.at(-1).id;break}
    const {mode,phase,source}=state
    const item={id,mode,source,phase}
    if(state.origin) Object.assign(item,{original:state.origin.id,caseId:state.origin.caseId})
    items.push(item)
  }
  result.unreadable=unreadable
  return result
}

export function publicView(state, reviews) {
  const { id, mode, source, phase, failedStep, packet } = state
  if (source !== 'fixtures') return { error: 'This run is available only in the local CLI.' }
  const phases = ['preparing','running','verifying','awaiting-review','rechecking','held','rejected','delivery-acknowledged']
  const invalid = { error:'Invalid ticket. Check the local CLI.' }
  if(!validHistory(state)||!isId(id))return invalid
  if(['awaiting-review','delivery-acknowledged'].includes(phase)&&(!packet||state.receipt!==receipt(state)))return invalid
  if (!phases.includes(phase) || !['openshell','local'].includes(mode) ||
      (failedStep && !phases.includes(failedStep))) return invalid
  const view = { id, mode, phase, failedStep }
  if (packet && ['awaiting-review','delivery-acknowledged'].includes(phase)) {
    const safe = ['bankTotal','ledgerTotal','matchedCount','matchedAmount','reviewCount','quarantinedNotes']
    if (!safe.every(k=>count(packet.summary[k]))) return invalid
    view.summary = Object.fromEntries(safe.map(k=>[k,packet.summary[k]]))
    if (reviews) {
      const allowed = ['Amount mismatch','Missing from ledger','Possible ledger duplicate',
        'Ambiguous deposits','Missing from bank']
      if (!packet.reviews.every(r=>/^E[0-9]{3}$/.test(r.id) && allowed.includes(r.reason))) return invalid
      view.exceptions = packet.reviews.map(({ id, reason }) => ({ id, reason }))
    }
  }
  return view
}
