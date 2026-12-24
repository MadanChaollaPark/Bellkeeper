import { open } from 'node:fs/promises'
import { reconcile } from './index.mjs'

async function readInput(path) {
  const file = await open(path, 'r')
  try {
    const stat = await file.stat()
    if (!stat.isFile() || stat.size > 32 * 1024 * 1024) throw new Error()
    const source = new TextDecoder('utf-8', { fatal: true }).decode(await file.readFile())
    let keys = 0
    const input = JSON.parse(source, (key, value, context) => {
      // Reject fractions rounded to integers by JSON.parse, even near 2^53.
      if (typeof value === 'number' && !/^(0|[1-9][0-9]*)$/.test(context.source)) throw new Error()
      if (value && typeof value === 'object' && !Array.isArray(value)) keys += Object.keys(value).length
      return value
    })
    // No legal field name or string value contains a colon. Extra separators
    // would allow a duplicate key to be silently overwritten by JSON.parse.
    for (const c of source) if (c === ':') keys--
    if (keys !== 0) throw new Error()
    return input
  } finally {
    await file.close()
  }
}

async function run(inputPath, reportPath) {
  const report = reconcile(await readInput(inputPath))
  const json = JSON.stringify(report, null, 2) + '\n'
  const output = await open(reportPath, 'wx', 0o600)
  try {
    await output.writeFile(json)
  } catch (error) {
    await output.truncate(0)
    throw error
  } finally {
    await output.close()
  }
}

if (process.argv.length !== 4) {
  console.error('Usage: node core/worker.mjs <safe-input.json> <report.json>')
  process.exitCode = 2
} else {
  try {
    await run(process.argv[2], process.argv[3])
  } catch {
    // Parser and filesystem errors can include raw data or sensitive paths.
    console.error('Report failed. Check the minimized input and choose a new writable output path.')
    process.exitCode = 1
  }
}
