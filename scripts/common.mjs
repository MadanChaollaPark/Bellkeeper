import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

export const root = fileURLToPath(new URL('../', import.meta.url))

export class UsageError extends Error {}

export function main(action) {
  try {
    if (Number(process.versions.node.split('.')[0]) < 22) {
      throw new UsageError('Install Node.js 22 or newer and rerun this command.')
    }
    action()
  } catch (error) {
    // Never print raw records, assertion diffs or paths from process errors.
    console.error('Bellkeeper: ' + (error instanceof UsageError ? error.message :
      'Check that the distribution is complete and the output location is writable.'))
    process.exitCode = 1
  }
}

export function options(names, usage) {
  const flags = Object.fromEntries(names.map(name => [name, { type: 'string' }]))
  try {
    const { values, tokens } = parseArgs({
      options: { ...flags, help: { type: 'boolean', short: 'h' } }, tokens: true,
    })
    if (values.help) {
      console.log(usage)
      return
    }
    if (tokens.length !== Object.keys(values).length || Object.values(values).some(v => !v)) {
      throw new Error()
    }
    return values
  } catch {
    throw new UsageError(usage)
  }
}

export function runNode(script, args, failure, timeout = 30_000) {
  if (!existsSync(join(root, script))) {
    throw new UsageError('Missing ' + script + '. Restore the complete Bellkeeper distribution.')
  }
  const child = spawnSync(process.execPath, [script, ...args], {
    cwd: root, encoding: 'utf8', windowsHide: true, timeout,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  if (child.status !== 0) {
    throw new UsageError(failure + (child.error?.code === 'ETIMEDOUT' ? ' The command timed out.' : ''))
  }
  return child.stdout
}
