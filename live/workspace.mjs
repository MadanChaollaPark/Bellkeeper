import { constants, copyFileSync, lstatSync, readdirSync, linkSync, mkdirSync, mkdtempSync, symlinkSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

export const root = resolve(import.meta.dirname, '..')
export const scratch = join(root, '.live-lab')

// Copy only regular files and directories. Using individual file operations also
// keeps the Windows lab usable in Korean directories on Node 22.23.4.
export function copyTree(from,to) {
  const entry=lstatSync(from)
  if(entry.isDirectory()) {
    mkdirSync(to,{recursive:true})
    for(const name of readdirSync(from)) copyTree(join(from,name),join(to,name))
  } else if(entry.isFile()) {
    mkdirSync(dirname(to),{recursive:true})
    copyFileSync(from,to,constants.COPYFILE_EXCL)
  } else throw Error('Expected a regular fixture file or directory.')
}

// A separate stock installation layout for every invocation. No shared
// tickets, inbox, guest log, home or writable state from an earlier take.
export function workspace() {
  mkdirSync(scratch, { recursive: true })
  const work = mkdtempSync(join(scratch, 'run-'))
  for (const name of [
    'office/model.mjs','office/tasks.mjs','openclaw/judge.mjs', 'openclaw/imports.mjs', 'openclaw/jobs.mjs', 'openclaw/plugin', 'core', 'bridge', 'adapter', 'fixtures',
    'lab/adapter.mjs', 'lab/cpio.mjs', 'lab/integrity.mjs'
  ]) copyTree(join(root, name), join(work, name))
  for (const name of ['.lab/kernel', '.lab/base.cpio', '.claw-lab/node-v24.24.0-win-x64/node.exe']) {
    mkdirSync(dirname(join(work, name)), { recursive: true })
    linkSync(join(root, name), join(work, name))
  }
  for (const name of ['.lab/qemu', '.claw-lab/node_modules']) {
    symlinkSync(join(root, name), join(work, name), 'junction')
  }
  return work
}
