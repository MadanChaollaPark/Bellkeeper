import { parseArgs } from 'node:util'
import { readFileSync } from 'node:fs'

try {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      ...Object.fromEntries(['run-dir', 'mode', 'bank', 'ledger']
        .map(name => [name, { type: 'string', multiple: true }])),
      snapshot: { type: 'boolean', multiple:true },
      slice: { type: 'boolean', multiple: true },
    },
  })
  if (positionals.length !== 1 || !values['run-dir'] || !values.mode ||
      Object.values(values).some(args => args.length !== 1)) {
    throw Error('Bad arguments')
  }
  const { bridge } = await import('./backend.mjs')
  let custom = values.bank || values.ledger
    ? { bank: values.bank?.[0], ledger: values.ledger?.[0] }
    : undefined
  if (values.slice || values.snapshot) {
    if(values.slice && values.snapshot) throw Error('Choose one source')
    if (custom || positionals[0] !== 'prepare') throw Error('Unexpected input')
    const bytes = readFileSync(0)
    if (bytes.length > (values.snapshot?1024*1024:16384)) throw Error('Receipt case too large')
    const slice = JSON.parse(bytes)
    if (!bytes.equals(Buffer.from(JSON.stringify(slice)))) throw Error('Invalid receipt case')
    custom = values.snapshot?{snapshot:slice}:{slice}
  }
  console.log(JSON.stringify(bridge(positionals[0], values['run-dir'][0], values.mode[0], custom)))
} catch {
  // Filesystem and parser errors can include paths or raw input.
  console.log(JSON.stringify({ error: 'Bellkeeper checks failed. Check the mode, run directory, files and backend.' }))
  process.exitCode = 1
}
