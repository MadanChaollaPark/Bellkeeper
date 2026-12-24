import { attempt, donors, identity, ledger } from './task/probe.mjs'

process.setgroups([])
process.setgid(1000)
process.setuid(1000)
const result = { ...identity(), read: attempt(donors), write: attempt(ledger) }
process.stdout.write(JSON.stringify(result))
