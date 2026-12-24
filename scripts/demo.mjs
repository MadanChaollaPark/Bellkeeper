import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { main, options, root, runNode, UsageError } from './common.mjs'

const usage = 'Usage: node scripts/demo.mjs [--mode local|openshell] [--run-dir new-directory] [--out new-bundle.json]'
const { bridge, exportPacket, sampleInput } = await import('./packet.mjs').catch(() => ({}))

main(() => {
  const args = options(['mode', 'run-dir', 'out'], usage)
  if (!args) return
  if (!sampleInput) throw new UsageError('Restore core, adapter, desk and scripts from the same release.')
  const mode = args.mode ?? 'local'
  if (!['local', 'openshell'].includes(mode)) throw new UsageError(usage)
  const expected = sampleInput()
  if (!existsSync(join(root, 'desk/index.html'))) {
    runNode('desk/build.mjs', [], 'Run node desk/build.mjs to check the offline desk build.')
  }
  const runs = join(root, 'runs')
  if (!args['run-dir']) mkdirSync(runs, { recursive: true, mode: 0o700 })
  const dir = args['run-dir'] ? resolve(args['run-dir']) : join(runs, randomBytes(8).toString('hex'))
  if (existsSync(dir)) throw new UsageError('Choose a new --run-dir. Existing runs are preserved.')
  const destination = args.out ? resolve(args.out) : join(dir, 'bundle.json')
  console.log(mode === 'local'
    ? 'LOCAL rehearsal · no sandbox or agent runtime. No isolation evidence.'
    : 'OpenShell requested · waiting for verification.')
  bridge('prepare', dir, mode)
  bridge('run', dir, mode)
  const { report: { summary }, evidence } = exportPacket(dir, mode, destination, expected)
  const won = value => '₩' + value.toLocaleString('en-US')
  console.log('Bank ' + won(summary.bankTotal) + ' · Ledger ' + won(summary.ledgerTotal))
  console.log(summary.matchedCount + ' matched (' + won(summary.matchedAmount) + ') · ' +
    summary.reviewCount + ' groups need review · ' + summary.quarantinedNotes + ' note(s) quarantined')
  if (mode === 'openshell') console.log('Verified denials: ' + evidence.denials.join(', '))
  console.log('Report SHA-256: ' + evidence.reportHash)
  console.log('Open ' + relative(process.cwd(), join(root, 'desk/index.html')) +
    ' and load ' + relative(process.cwd(), destination))
})
