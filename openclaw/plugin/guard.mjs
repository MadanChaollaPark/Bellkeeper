import { hash } from 'node:crypto'
import { mkdirSync, lstatSync } from 'node:fs'
import { join } from 'node:path'

export const isId = v => typeof v === 'string' && /^[a-f0-9]{16}$/.test(v)
export const isCase = v => typeof v === 'string' && /^E(?:00[1-9]|0[1-9]\d|[1-9]\d{2,5})$/.test(v)
export function directory(path, create=false) {
  if (create) mkdirSync(path, {recursive:true,mode:0o700})
  if (!lstatSync(path).isDirectory()) throw Error('Expected a private local directory.')
  return path
}

// Use the original run's SQLite writer lock across its whole family. The OS
// releases it on process death. No approval, ticket or private data goes here.
export function exclusive(lab, family, action) {
  if (!isId(family)) throw Error('Invalid run ID.')
  const dir = directory(join(directory(lab,true),'guards'),true)
  const file = join(dir,family+'.sqlite')
  const info=lstatSync(file,{throwIfNoEntry:false})
  if(info && (!info.isFile() || info.nlink!==1)) throw Error('Check the private guard directory.')
  const sqlite=process.getBuiltinModule('node:sqlite')
  if(!sqlite) throw Error('Use the included Node runtime or Node 22.13+ with SQLite.')
  let db
  try {
    db = new sqlite.DatabaseSync(file)
    db.exec('PRAGMA busy_timeout=1200; BEGIN IMMEDIATE')
  } catch {
    db?.close()
    throw Error('Review busy or unavailable. Check status before retrying.')
  }
  try { return action() }
  finally { db.close() }
}

// Detect changed packet contents before displaying or acknowledging them.
// This is a local consistency check. It cannot authenticate a trusted host.
export function receipt({ id, mode, source, input, packet, prepareHash, evidenceHash, origin, recoveries }) {
  return hash('sha256',JSON.stringify({ id, mode, source, input, packet, prepareHash, evidenceHash, origin, recoveries })).slice(0, 16)
}

// Whitelist actual lifecycle edges. A recovery only requeues verified work.
// Unfinished preparation and execution can only be placed on hold.
const transitions = {
  new:['preparing'], preparing:['running','held'], running:['verifying','held'],
  verifying:['awaiting-review','held'], 'awaiting-review':['rechecking','rejected'],
  rechecking:['delivery-acknowledged','awaiting-review','held']
}
export function validHistory(s) {
  if(!Array.isArray(s.history) || !s.history.length || s.phase!==s.history.at(-1))return false
  let prev='new', recoveries=0
  for(const step of s.history) {
    if(typeof step!=='string'||!Object.hasOwn(transitions,prev)||!transitions[prev].includes(step)) return false
    if(prev==='rechecking' && step==='awaiting-review') recoveries++
    prev=step
  }
  return (s.recoveries??0)===recoveries && (s.phase==='held'?
    s.failedStep===s.history.at(-2) && !Object.hasOwn(s,'receipt'):!Object.hasOwn(s,'failedStep'))
}
