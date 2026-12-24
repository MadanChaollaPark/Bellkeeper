import { spawnSync } from 'node:child_process'
import { lstatSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { main, root, UsageError } from './common.mjs'

// Keep discovery independent of shell globs and of any local lab installation.
const suites = ['adapter', 'benchmark', 'bridge', 'core', 'desk', 'judge', 'lab', 'office', 'openclaw', 'test']
const skip = new Set(['node_modules', 'runs', 'runtime', 'dist', 'out', 'build', 'coverage', 'vendor'])

function discover(dir) {
  const base = join(root, dir)
  const stat = lstatSync(base, { throwIfNoEntry: false })
  if (!stat?.isDirectory()) return []
  return readdirSync(base, { withFileTypes: true }).flatMap(entry => {
    if (entry.name.startsWith('.') || skip.has(entry.name)) return []
    const path = dir + '/' + entry.name
    if (entry.isDirectory()) return discover(path)
    // This suite needs the optional OpenClaw installation and writes live tickets.
    if (path === 'openclaw/integration.test.mjs') return []
    return entry.isFile() && /\.test\.[cm]?js$/.test(entry.name) ? [path] : []
  })
}

main(() => {
  const files = suites.flatMap(discover).sort()
  if (!files.includes('core/index.test.mjs') || !files.includes('test/demo.test.mjs')) {
    throw new UsageError('Incomplete test suite. Restore the core and integration tests.')
  }
  console.log('Offline checks (' + files.length + ' files)\n' + files.join('\n'))
  const result = spawnSync(process.execPath, [
    '--test', '--test-reporter=spec', '--test-concurrency=1', ...files,
  ], {
    cwd: root, stdio: 'inherit', windowsHide: true,
    env: { ...process.env, BELLKEEPER_TEST_OPENSHELL: '0', BELLKEEPER_CAPTURE: '0' },
  })
  if (result.status === null) throw new UsageError('Could not run the Node.js test suite.')
  process.exitCode = result.status
})
