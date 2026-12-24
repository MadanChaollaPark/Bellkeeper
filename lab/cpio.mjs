// Linux initramfs "newc". Regular files, directories, symlinks and /dev/console.
import { writeFileSync } from 'node:fs'

export class Archive {
  constructor(fd) {
    this.fd = fd
    this.inode = 0
  }
  add(name, content = '', mode = 0o100644, major = 0, minor = 0) {
    const path = Buffer.from(name + '\0')
    const data = typeof content === 'string' ? Buffer.from(content) : content
    const fields = [++this.inode, mode, 0, 0, 1, 0, data.length, 0, 0, major, minor, path.length, 0]
    const header = '070701' + fields.map(x => x.toString(16).padStart(8, '0')).join('')
    const pad = n => Buffer.alloc((-n) & 3)
    for (const part of [header, path, pad(header.length + path.length), data, pad(data.length)]) {
      writeFileSync(this.fd, part)
    }
  }
  dir(name) { this.add(name, '', 0o40755) }
  finish() { this.add('TRAILER!!!', '', 0) }
}
