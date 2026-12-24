// Windows x64 only. Extract portable executables as data. Never run an installer.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, renameSync, rmSync, statfsSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { build } from './image.mjs'
import { kernel, image, matches, qemu } from './integrity.mjs'

if (process.platform !== 'win32' || process.arch !== 'x64') throw Error('Requires Windows x64')
const root = fileURLToPath(new URL('../.lab/', import.meta.url))
mkdirSync(root, { recursive: true })
process.chdir(root)
if (!existsSync('.gitignore')) writeFileSync('.gitignore', '*\n', { flag: 'wx' })
const disk = statfsSync('.')
if (disk.bavail * disk.bsize < 2 * 1024 ** 3) throw Error('Allow at least 2 GiB free disk space')
const run = (cmd, ...args) => execFileSync(cmd, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'] })
const seven = 'https://github.com/ip7z/7zip/releases/download/26.06/'
const alpine = 'https://dl-cdn.alpinelinux.org/alpine/v3.23/releases/x86_64/'
const deb = 'https://deb.debian.org/debian/pool/main/g/'
const release = 'https://github.com/ai-openshell/openshell/releases/download/v0.0.116/'
const sources = [
  ['7zr.exe', seven + '7zr.exe', 'e80db2dad715a6c5adabe292d31ed54e11f4e9b99ca349827b50573b175891bc'],
  ['7z2606-x64.exe', seven + '7z2606-x64.exe', '9b697f65ecc2d9b0152f5ee96d72dde522a7827690349d9307935dacf40f42ec'],
  ['qemu.exe', 'https://qemu.weilnetz.de/w64/2026/qemu-w64-setup-20261213.exe',
    'ab1bfb3038718415ca20fe1243ed5af6cd5aabd9a20884af003a2398361ce57a238e05377b80a1b0e077886bb26d8dbd162f40b9bd582b0c3b0f2b8cbca73bee'],
  ['root.tar.gz', alpine + 'alpine-minirootfs-3.23.8-x86_64.tar.gz', '56e2810205c17a5dff78cdd7b2c2af4ccdef16f18d765d5bb0f527438b136676'],
  ['libc.deb', deb + 'glibc/libc6_2.36-9+deb12u14_amd64.deb', 'ba4f88f73dbc3ae9055f3c20f4523bfdbaf1ad13ff95e258924f77d20b4fbedf'],
  ['libgcc.deb', deb + 'gcc-12/libgcc-s1_12.2.0-14+deb12u1_amd64.deb', '3016e62cb4b7cd8038822870601f5ed131befe942774d0f745622cc77d8a88f7'],
  ['libstdcpp.deb', deb + 'gcc-12/libstdc++6_12.2.0-14+deb12u1_amd64.deb', '5cd3171216d4ab0fc911cfe9c35509bf2dd8f47761c43b7f6a4296701551a24d'],
  ['node.tar.gz', 'https://nodejs.org/dist/v22.24.0/node-v22.24.0-linux-x64.tar.gz', '041b90ba23e6cdf953295aa9eb437e4eba1e161eb492d52b63c1860ae428a463'],
  ['openshell.tar.gz', release + 'openshell-x86_64-unknown-linux-musl.tar.gz', '4fb4476d80a1875a0b83547ec3aba999cf0a2e2d75f95f2f709b622e2103520e'],
  ['openshell-sandbox.tar.gz', release + 'openshell-sandbox-x86_64-unknown-linux-musl.tar.gz', '0bb160f73e5007338b94e3c868f66f50c71cd65c27c932ed9a4fa67c49e6d423'],
]

async function ensure(name, url, digest) {
  if (await matches(name, digest)) return
  console.log('Fetching', name)
  const part = name + '.part'
  run('curl.exe', '-q', '-fsSL', '--proto', '=https', '--retry', '2', '--max-time', '600', '-o', part, url)
  if (!await matches(part, digest)) throw Error('Checksum mismatch for ' + name)
  renameSync(part, name)
}

for (const source of sources) await ensure(...source)
try {
  await ensure('kernel', alpine + 'netboot/vmlinuz-virt', kernel)
} catch {
  // The small standalone kernel rotates. Recover exactly the same bytes from the release archive.
  await ensure('netboot.tar.gz', alpine + 'alpine-netboot-3.23.8-x86_64.tar.gz',
    '4493712e6795ff0bca9549312c7a830bab9356546832120f0f4b0c1b21d108fa')
  const path = run('tar.exe', '-tf', 'netboot.tar.gz').toString().split(/\r?\n/).find(x => x.endsWith('/vmlinuz-virt'))
  if (!path) throw Error('Kernel missing from release archive')
  writeFileSync('kernel.part', execFileSync('tar.exe', ['-xOf', 'netboot.tar.gz', path],
    { windowsHide: true, maxBuffer: 32 * 1024 ** 2 }))
  if (!await matches('kernel.part', kernel)) throw Error('Kernel checksum mismatch')
  renameSync('kernel.part', 'kernel')
}
console.log('Extracting portable QEMU and building a Linux initramfs')
run('./7zr.exe', 'x', '-y', '7z2606-x64.exe', '-o7z', '7z.exe', '7z.dll')
run('./7z/7z.exe', 'x', '-y', '-oqemu', 'qemu.exe', 'qemu-system-x86_64.exe', '*.dll', 'share\\*.bin')
if (!await matches('qemu/qemu-system-x86_64.exe', qemu)) throw Error('Unexpected QEMU executable hash')
build()
if (!await matches('base.cpio', image)) {
  rmSync('base.cpio')
  throw Error('Unexpected initramfs hash')
}
console.log('Bellkeeper lab ready')
