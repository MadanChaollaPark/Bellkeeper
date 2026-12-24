import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync, copyFileSync, readFileSync, mkdtempSync, rmSync } from 'node:fs'
import { join, resolve, dirname } from 'node:path'

const here = import.meta.dirname
const root = resolve(here, '..')
const lab = join(root, '.claw-lab')
const home = join(lab, 'home')
const cli = join(lab, 'node_modules/openclaw/openclaw.mjs')
const win = process.platform === 'win32'
const archive = 'node-v24.24.0-' + (win ? 'win' : process.platform) + '-' + process.arch
const file = archive + (win ? '.zip' : '.tar.gz')
const sums = {
  'node-v24.24.0-win-x64.zip': '97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc',
  'node-v24.24.0-linux-x64.tar.gz': 'dde10a3a9dc4b3a942ecd0aef322dd9ed3ad869eebe7988cfba8101efd6ea937',
  'node-v24.24.0-linux-arm64.tar.gz': 'b6f6681e3560e4d61ffbcd6686e25640624276f4b6b28015647bbeee0fb9a5a8'
}
const runtime = join(lab, archive)
const node = join(runtime, win ? 'node.exe' : 'bin/node')
const tmp = join(lab, 'tmp')
for (const dir of [home, tmp]) mkdirSync(dir, { recursive: true, mode: 0o700 })
const env = {
  BELLKEEPER_ROOT: root,
  HOME: home, USERPROFILE: home, TMP: tmp, TEMP: tmp, TMPDIR: tmp,
  XDG_CONFIG_HOME: join(home, 'config'), XDG_CACHE_HOME: join(home, 'cache'),
  APPDATA: join(home, 'appdata'), LOCALAPPDATA: join(home, 'local'),
  PATH: dirname(node) + (win ? ';' : ':') + process.env.PATH,
  OPENCLAW_HOME: home, OPENCLAW_STATE_DIR: join(home, 'state'),
  OPENCLAW_NO_RESPAWN: '1',
  NODE_COMPILE_CACHE: join(lab, 'compile-cache'),
  npm_config_cache: join(lab, 'cache'), npm_config_userconfig: join(home, '.npmrc'),
  NO_COLOR: '1'
}
for (const key of ['SystemRoot', 'ComSpec', 'PATHEXT', 'WINDIR', 'LANG']) {
  if (process.env[key]) env[key] = process.env[key]
}
function exec(bin, args, cwd = lab) {
  const stdio = cwd === root ? 'inherit' : ['ignore', 2, 2]
  const result = spawnSync(bin, args, { stdio, windowsHide: true, cwd, env })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
}
const args = process.argv.slice(2)
const offline = args[0] === '--offline'
if (offline) args.shift()
if (!args.length) args.push('--help')
if (!['office', 'start', 'agent-demo', 'compare', 'scan', 'queue', 'prune', 'cancel', 'dispatch', 'brief', 'list', 'recover', 'inbox', 'status', 'request', 'recheck', 'approve', 'reject', '--help', 'setup'].includes(args[0]) ||
    args.slice(1).some(arg => arg.startsWith('-'))) {
  throw new Error('Run node openclaw/judge.mjs --help for commands.')
}
if (!existsSync(node) || !existsSync(cli) || existsSync(join(dirname(cli), '.openclaw-lifecycle-pending'))) {
  if (offline) throw new Error('Missing portable runtime. Run node openclaw/judge.mjs setup first.')
  if (!sums[file]) throw new Error('Use Windows x64 or Linux x64/arm64.')
  if (!existsSync(node)) {
    console.error('Downloading portable Node 24.24.0 into .claw-lab …')
    const response = await fetch('https://nodejs.org/dist/v24.24.0/' + file)
    if (!response.ok) throw new Error('Node download failed')
    const bytes = Buffer.from(await response.arrayBuffer())
    if (createHash('sha256').update(bytes).digest('hex') !== sums[file]) throw new Error('Bad Node checksum')
    writeFileSync(join(lab, file), bytes)
    exec('tar', ['-xf', file])
  }
  console.error('Installing locked OpenClaw dependencies under .claw-lab …')
  for (const name of ['package.json', 'package-lock.json']) copyFileSync(join(here, 'runtime', name), join(lab, name))
  const npm = join(runtime, win ? 'node_modules/npm/bin/npm-cli.js' : 'lib/node_modules/npm/bin/npm-cli.js')
  exec(node, [npm, 'ci', '--ignore-scripts', '--no-fund', '--no-audit', '--no-update-notifier', '--loglevel=error'])
  // Only the pinned OpenClaw package runs its required lifecycle hook.
  exec(node, [join(dirname(cli), 'scripts/postinstall-bundled-plugins.mjs')], dirname(cli))
}
const pkg = JSON.parse(readFileSync(join(dirname(cli), 'package.json')))
if (pkg.version !== '2026.12.13') throw new Error('Unexpected OpenClaw version.')
// CLI startup may migrate its SQLite database. Give concurrent invocations
// independent scratch databases. Durable workflow tickets live outside these.
const stateDir = mkdtempSync(join(tmp, 'cli-state-'))
env.OPENCLAW_STATE_DIR = stateDir
env.OPENCLAW_CONFIG_PATH = join(stateDir, 'openclaw.json')
process.on('exit', () => {
  if (dirname(resolve(stateDir)) === tmp) {
    rmSync(stateDir, { recursive: true, force: true, maxRetries: 3 })
  }
})
writeFileSync(env.OPENCLAW_CONFIG_PATH, JSON.stringify({
  update: { checkOnStart: false },
  agents: { defaults: { workspace: join(home, 'workspace') } },
  plugins: {
    allow: ['bellkeeper'], load: { paths: [join(here, 'plugin')] },
    entries: { bellkeeper: { enabled: true } }
  }
}, null, 2))
exec(node, [cli, ...(args[0] === 'setup' ? ['--version'] : ['bellkeeper', ...args])], root)
