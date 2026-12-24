import { createHash } from 'node:crypto'
import { createReadStream, existsSync } from 'node:fs'

export const kernel = '0c41150f2c75a1edf0456ffeb54880837fd9cba86cbf3a351c4a1c94b6ab7978'
export const image = 'e3c895a09cfef8c7c8dbd955bd636c6d453c5efbfb4f95dcf9f39da58abd4288'
export const qemu = 'eb707cb52de285593b7c40f86276564520e238b492844e5ddd93b8b569f4240c'

export async function matches(path, digest) {
  if (!existsSync(path)) return false
  const hash = createHash(digest.length === 128 ? 'sha512' : 'sha256')
  for await (const chunk of createReadStream(path)) hash.update(chunk)
  return hash.digest('hex') === digest
}
