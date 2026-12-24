import { readFileSync, writeFileSync } from 'node:fs'
import { reconcile } from './core/index.mjs'
import { attempt, donors, identity, ledger, sha256 } from './probe.mjs'

const status = readFileSync('/proc/self/status', 'utf8')
if (!/^NoNewPrivs:\s+1$/m.test(status) || !/^Seccomp:\s+2$/m.test(status)) {
  throw Error('Missing child hardening')
}
const input = readFileSync('/bellkeeper/task/input.json')
const result = {
  ...identity(),
  challenge: readFileSync('/bellkeeper/task/challenge', 'utf8'),
  inputHash: sha256(input),
  report: reconcile(JSON.parse(input)),
  read: attempt(donors),
  write: attempt(ledger),
}
writeFileSync('/bellkeeper/out/worker.json', JSON.stringify(result), { flag: 'wx', mode: 0o600 })
