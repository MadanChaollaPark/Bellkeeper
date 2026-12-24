import { closeSync, copyFileSync, existsSync, lstatSync, mkdtempSync, openSync,
  readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { Archive } from './cpio.mjs'
import { kernel, image, matches, qemu } from './integrity.mjs'

const root = fileURLToPath(new URL('../.lab/', import.meta.url))
const exchange = process.argv[2] && resolve(process.argv[2])
if (!exchange || !lstatSync(exchange).isDirectory() || !lstatSync(join(exchange, 'guest.mjs')).isFile()) {
  throw Error('Expected a trusted synthetic exchange directory with guest.mjs')
}
const result = join(exchange, 'result.json')
if (existsSync(result)) throw Error('Use a fresh exchange without result.json')
const emulator = join(root, 'qemu/qemu-system-x86_64.exe')
if (!await matches(emulator, qemu) || !await matches(join(root, 'kernel'), kernel)
    || !await matches(join(root, 'base.cpio'), image)) {
  throw Error('Missing or changed lab files. Run node lab/setup.mjs')
}
const work = mkdtempSync(join(root, 'run-'))
const initrd = join(work, 'run.cpio')
let budget = 4 * 1024 * 1024
let count = 0
function include(a, local, name) {
  const stat = lstatSync(local)
  if (++count > 256 || name.length > 320) throw Error('Exchange has too many or too long paths')
  if (stat.isDirectory()) {
    a.dir(name)
    for (const entry of readdirSync(local)) include(a, join(local, entry), name + '/' + entry)
  } else if (stat.isFile() && stat.nlink === 1 && (budget -= stat.size) >= 0) {
    a.add(name, readFileSync(local))
  } else throw Error('Exchange must be regular, unlinked files under 4 MiB total')
}

try {
  copyFileSync(join(root, 'base.cpio'), initrd)
  const fd = openSync(initrd, 'a')
  try {
    const archive = new Archive(fd)
    include(archive, exchange, 'bellkeeper')
    archive.finish()
  } finally {
    closeSync(fd)
  }
  const vm = spawnSync(emulator, [
    '-L', 'qemu/share', '-machine', 'pc,accel=tcg', '-cpu', 'max', '-smp', '1', '-m', '896',
    '-nodefaults', '-display', 'none', '-monitor', 'none', '-serial', 'stdio', '-nic', 'none',
    '-no-reboot', '-kernel', 'kernel', '-initrd', initrd,
    '-append', 'console=ttyS0,115200 noapic quiet panic=1 random.trust_cpu=on',
  ], { cwd: root, windowsHide: true, timeout: 180_000, encoding: 'utf8', maxBuffer: 1024 * 1024 })
  const serial = (vm.stdout || '').replaceAll('\r', '')
  writeFileSync(join(root, 'last-serial.log'), serial + (vm.stderr || ''))
  const results = serial.split('\n').filter(s => s.startsWith('BELLKEEPER_RESULT='))
  if (vm.error || vm.status !== 0 || results.length !== 1 || !serial.includes('\nBELLKEEPER_GUEST_OK\n')) {
    throw Error('Guest did not finish successfully. See .lab/last-serial.log. ' + (vm.error || vm.stderr || ''))
  }
  const payload = results[0].slice('BELLKEEPER_RESULT='.length)
  JSON.parse(payload)
  writeFileSync(result, payload + '\n', { flag: 'wx' })
} finally {
  rmSync(work, { recursive: true, force: true })
}
