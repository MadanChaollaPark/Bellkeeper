import { closeSync, openSync, readFileSync, mkdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { Archive } from './cpio.mjs'

export function build() {
  const run = (file, ...args) => execFileSync(file, args, { windowsHide: true, maxBuffer: 160 * 1024 ** 2 })
  const extract = (archive, entry) => run('tar.exe', '-xOf', archive, entry)
  const fd = openSync('base.cpio', 'w')
  const a = new Archive(fd)
  try {
    for (const dir of ['bin', 'dev', 'etc', 'etc/openshell', 'home', 'home/sandbox', 'lib',
      'lib/x86_64-linux-gnu', 'lib64', 'proc', 'root', 'run', 'sandbox', 'sbin', 'sys', 'tmp',
      'usr', 'usr/bin', 'usr/lib', 'usr/sbin', 'var', 'var/log']) a.dir(dir)
    a.add('dev/console', '', 0o20600, 5, 1)
    a.add('bin/sh', '/bin/busybox', 0o120777)
    a.add('etc/passwd', 'root:x:0:0:root:/root:/bin/sh\nsandbox:x:1000:1000:sandbox:/sandbox:/bin/sh\n')
    a.add('etc/group', 'root:x:0:\nsandbox:x:1000:\n')
    a.add('etc/hosts', '127.0.0.1 localhost\n')
    a.add('etc/resolv.conf', '')
    const exe = (name, archive, entry) => a.add(name, extract(archive, entry), 0o100755)
    for (const name of ['bin/busybox', 'lib/ld-musl-x86_64.so.1']) exe(name, 'root.tar.gz', './' + name)
    for (const pkg of ['libc', 'libgcc', 'libstdcpp']) {
      mkdirSync(pkg, { recursive: true })
      run('tar.exe', '-xf', pkg + '.deb', '-C', pkg, 'data.tar.xz')
      run('7z/7z.exe', 'e', '-y', '-o' + pkg, pkg + '/data.tar.xz')
    }
    const lib = 'lib/x86_64-linux-gnu/'
    const ld = 'ld-linux-x86-64.so.2'
    for (const name of [ld, 'libc.so.6', 'libdl.so.2', 'libm.so.6', 'libpthread.so.0', 'librt.so.1']) {
      exe(lib + name, 'libc/data.tar', './' + lib + name)
    }
    a.add('lib64/' + ld, '/' + lib + ld, 0o120777)
    exe(lib + 'libgcc_s.so.1', 'libgcc/data.tar', './' + lib + 'libgcc_s.so.1')
    exe(lib + 'libstdc++.so.6', 'libstdcpp/data.tar', './usr/' + lib + 'libstdc++.so.6.0.30')
    for (const name of ['openshell', 'openshell-sandbox']) exe('usr/bin/' + name, name + '.tar.gz', name)
    exe('usr/bin/node', 'node.tar.gz', 'node-v22.24.0-linux-x64/bin/node')
    a.add('init', readFileSync(new URL('./init.sh', import.meta.url), 'utf8').replaceAll('\r\n', '\n'), 0o100755)
    a.finish()
  } finally {
    closeSync(fd)
  }
}
