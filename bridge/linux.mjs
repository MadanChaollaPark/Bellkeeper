// One-shot reproduction IN a dedicated disconnected Linux VM. No sudo, no
// system changes on a normal networked host, no reuse of existing directories.
import { strict as assert } from 'node:assert'
import { execFileSync } from 'node:child_process'
import {
  chmodSync, constants, copyFileSync, mkdirSync, readdirSync,
} from 'node:fs'
import { join } from 'node:path'

assert.equal(process.platform, 'linux')
assert.equal(process.env.BELLKEEPER_DISPOSABLE_VM, '1')
assert.equal(process.getuid(), 0)
assert.deepEqual(readdirSync('/sys/class/net'), ['lo'])
const exchange = process.argv[2]
mkdirSync('/bellkeeper')
for (const dir of ['vault', 'task', 'task/core']) mkdirSync('/bellkeeper/' + dir)
for (const name of [
  'guest.mjs', 'control.mjs', 'policy.rego', 'policy.yaml',
  'vault/donors.txt', 'vault/ledger.json', 'task/challenge', 'task/input.json',
  'task/worker.mjs', 'task/probe.mjs',
  'task/core/index.mjs', 'task/core/minimize.mjs', 'task/core/schema.mjs',
]) {
  const target = '/bellkeeper/' + name
  copyFileSync(join(exchange, name), target, constants.COPYFILE_EXCL)
  chmodSync(target, 0o644)
}
execFileSync('/usr/bin/node', ['/bellkeeper/guest.mjs'], {
  env: { PATH: '/usr/bin:/bin' }, timeout: 180_000, stdio: ['ignore', 'ignore', 'inherit'],
})
copyFileSync('/bellkeeper/result.json', join(exchange, 'result.json'), constants.COPYFILE_EXCL)
