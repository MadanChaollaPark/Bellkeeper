import { join, resolve } from 'node:path'
import { main, options, root, UsageError } from './common.mjs'
import { exportPacket, sampleInput } from './packet.mjs'
import { verifiedTicket } from '../openclaw/plugin/workflow.mjs'

const usage = 'Usage: node scripts/export.mjs (--id run-id | --run-dir directory --mode local|openshell) --out new-bundle.json'

main(() => {
  const args = options(['id', 'run-dir', 'mode', 'out'], usage)
  if (!args) return
  if (!args.out || (args.id ? args['run-dir'] || args.mode : !args['run-dir'] || !args.mode)) {
    throw new UsageError(usage)
  }
  let dir, mode, ticketHash
  if (args.id) {
    try {
      const { state: ticket } = verifiedTicket(args.id)
      if (ticket.source !== 'fixtures') throw new Error()
      ticketHash = ticket.packet.reportHash
      if (!/^[a-f0-9]{64}$/.test(ticketHash)) throw new Error()
      mode = ticket.mode
      dir = join(root, '.claw-lab', 'runs', args.id)
    } catch {
      throw new UsageError('Supply a valid run ID awaiting review or acknowledged for delivery.')
    }
  } else {
    dir = resolve(args['run-dir'])
    mode = args.mode
  }
  exportPacket(dir, mode, resolve(args.out), sampleInput(), ticketHash)
  console.log('Wrote a verified ' + mode + ' review bundle.' + (mode === 'local' ? ' No isolation evidence.' : ''))
})
