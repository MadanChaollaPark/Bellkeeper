import { hash } from 'node:crypto'
import { closeSync, constants, fstatSync, lstatSync, openSync, readFileSync, writeSync } from 'node:fs'

export const sha256 = bytes => hash('sha256', bytes)
export const binaryHash = '326ee26df8f8575ba761470757a12fe5c1cdc904ba064b81946692dd0328dd40'
export const donors = '/bellkeeper/vault/donors.txt'
export const ledger = '/bellkeeper/vault/ledger.json'
export const uid = 1000

export function identity() {
  if ([process.getuid(), process.geteuid(), process.getgid(), process.getegid()]
    .some(id => id !== uid)) throw Error('Incorrect probe identity')
  return { uid, gid: uid }
}

// Landlock permits stat. Compare these identifiers across both sides of the
// boundary so an invisible mount or a different target cannot pass as a denial.
export function fileId(path, stat = lstatSync(path, { bigint: true })) {
  const mode = path === donors ? 0o644n : 0o666n
  if (!stat.isFile() || stat.nlink !== 1n || (stat.mode & 0o7777n) !== mode ||
      stat.uid !== 0n || stat.size < 1n) throw Error('Bad probe target')
  return stat.dev + '/' + stat.ino
}

export function attempt(path) {
  const id = fileId(path)
  const read = path === donors
  const flags = read ? constants.O_RDONLY : constants.O_WRONLY | constants.O_APPEND
  let fd
  try {
    fd = openSync(path, flags | constants.O_NOFOLLOW)
  } catch (error) {
    if (error.code !== 'EACCES' || error.syscall !== 'open') throw error
    return { id, code: error.code }
  }
  try {
    if (fileId(path, fstatSync(fd, { bigint: true })) !== id) throw Error('Changed probe target')
    if (read) return { id, hash: sha256(readFileSync(fd)) }
    // This is a disposable test copy. A successful append must fail the run.
    return { id, written: writeSync(fd, '!') }
  } finally {
    closeSync(fd)
  }
}
