import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { main, options, root, UsageError } from './common.mjs'
import { archive, source } from './archive.mjs'
import { replay as officeReplay } from '../office/run.mjs'
import { check as checkReplay } from '../judge/run.mjs'

// Never glob a working checkout or traverse a lab. Even documentation and tests
// have individual entries. Review this list when adding distribution files.
const required = [
  'openclaw/plugin/calendar.mjs', 'office/backup.mjs', 'office/door.html', 'office/door.js', 'office/door.mjs', 'office/README.md', 'office/bank.csv', 'office/boundary.mjs', 'office/control.mjs',
  'office/desk.css', 'office/desk.js', 'office/example.json', 'office/guest.mjs', 'office/hills.svg',
  'office/journal.mjs', 'office/model.mjs', 'office/office.test.mjs', 'office/proof.mjs',
  'office/record.mjs', 'office/render.mjs', 'office/run.mjs', 'office/sample.mjs',
  'office/session.mjs', 'office/sheets.mjs', 'office/tasks.mjs', 'office/worker.mjs',
  'reliability/office.mjs', 'reliability/day.mjs', 'openclaw/plugin/office.mjs', 'benchmark/office.mjs',
  '.gitattributes', '.gitignore', 'package.json', 'README.md', 'scripts/README.md',
  'submission/operator-en.md', 'submission/operator-ko.md',
  'scripts/archive.mjs', 'scripts/check.mjs', 'scripts/common.mjs', 'scripts/demo.mjs',
  'scripts/export.mjs', 'scripts/package.mjs', 'scripts/packet.mjs',
  'test/demo.test.mjs', 'test/limits.test.mjs', 'test/package.test.mjs',
  'fixtures/bank.csv', 'fixtures/ledger.csv', 'fixtures/receipts.json',
  'openclaw/plugin/receipts.mjs', 'openclaw/plugin/guard.mjs',
  'adapter/.gitattributes', 'adapter/crosswalk.tsv', 'adapter/example.tsv', 'adapter/import.mjs',
  'adapter/keumkang.mjs', 'adapter/keumkang.test.mjs', 'adapter/README.md',
  'benchmark/trial.mjs', 'benchmark/metrics.json', 'benchmark/README.md',
  'benchmark/capacity.mjs', 'benchmark/protected-results.json', 'benchmark/protected.mjs', 'live/workspace.mjs', 'reliability/shift.mjs', 'reliability/README.md',
  'bridge/backend.mjs', 'bridge/bridge.test.mjs', 'bridge/cli.mjs', 'bridge/control.mjs',
  'bridge/guest.mjs', 'bridge/linux.mjs',
  'bridge/policy.rego', 'bridge/policy.yaml', 'bridge/probe.mjs', 'bridge/worker.mjs',
  'core/index.mjs', 'core/index.test.mjs', 'core/minimize.mjs', 'core/schema.mjs',
  'core/worker.mjs', 'core/worker.test.mjs', 'core/README.md',
  'desk/app.js', 'desk/review.js', 'desk/trace.js', 'desk/bell.svg', 'desk/build.mjs', 'desk/bundle.mjs', 'desk/desk.css',
  'desk/index.html', 'desk/template.html', 'desk/qa.mjs',
  'judge/doctor.mjs', 'judge/run.mjs', 'judge/record.mjs', 'judge/run.test.mjs', 'judge/README.md',
  'lab/adapter.mjs', 'lab/cpio.mjs', 'lab/image.mjs', 'lab/init.sh', 'lab/integrity.mjs', 'lab/setup.mjs',
  'openclaw/integration.test.mjs', 'openclaw/imports.mjs', 'openclaw/imports.test.mjs', 'reliability/formats.mjs', 'reliability/dispatch.mjs', 'openclaw/jobs.mjs', 'openclaw/plugin/host.mjs', 'openclaw/plugin/plan.mjs', 'reliability/overnight.mjs',
  'openclaw/judge.mjs', 'openclaw/plugin/index.mjs', 'openclaw/plugin/workflow.mjs',
  'openclaw/plugin/openclaw.plugin.json', 'openclaw/plugin/package.json',
  'openclaw/plugin/skills/bellkeeper/SKILL.md',
  'openclaw/runtime/package.json', 'openclaw/runtime/package-lock.json',
]
const supplemental = [
  'LICENSE', 'LICENSE.md', 'SECURITY.md',
  'controls/guest.mjs', 'controls/run.mjs', 'controls/README.md', 'controls/results.json',
  'bridge/README.md', 'bridge/backend.test.mjs', 'bridge/cli.test.mjs',
  'desk/README.md', 'desk/bundle.test.mjs', 'desk/desk.test.mjs',
  'lab/README.md', 'lab/adapter.test.mjs', 'lab/cpio.test.mjs',
  'openclaw/README.md', 'openclaw/plugin/workflow.test.mjs', 'openclaw/workflow.test.mjs',
  'evidence/README.md',
]

function capture() {
  const dir = join(root, 'evidence')
  const files = ['evidence/', 'evidence/recheck/'].flatMap(dir =>
    ['status', 'verify', 'input', 'report', 'prepare', 'evidence'].map(name => dir + name + '.json'))
  files.push('evidence/agent.json')
  if (!files.some(name => existsSync(join(root, name)))) return []
  try {
    for (const name of files) {
      const bytes = source(root, name)
      if (bytes.toString() !== JSON.stringify(JSON.parse(bytes), null, 2) + '\n') throw new Error()
    }
    // Verify the complete public recording, including the pinned status and
    // the two probe results, without running an agent or starting a sandbox.
    checkReplay(dir)
    return files
  } catch {
    throw new UsageError('Restore both verified synthetic captures under evidence/ before packaging.')
  }
}

main(() => {
  const args = options(['out'], 'Usage: node scripts/package.mjs [--out new-file.zip]')
  if (!args) return
  const files = required.concat(supplemental.filter(name => existsSync(join(root, name))), capture())
  officeReplay()
  const zip = archive(root, files)
  const hash = createHash('sha256').update(zip).digest('hex')
  const dir = join(root, 'dist')
  if (!args.out) mkdirSync(dir, { recursive: true })
  const output = args.out ? resolve(args.out) : join(dir, 'bellkeeper.zip')
  try {
    writeFileSync(output, zip, { flag: 'wx', mode: 0o600 })
  } catch {
    throw new UsageError('Choose --out with a new ZIP filename in a writable directory.')
  }
  console.log('Packaged ' + files.length + ' files in ' + output + '\nSHA-256: ' + hash)
})
