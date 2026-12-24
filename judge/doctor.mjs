// A local inventory. Never boot a VM, install software or open operator tickets.
import { lstatSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { kernel, image, qemu, matches } from '../lab/integrity.mjs'
import { check, render } from './run.mjs'

const root=resolve(import.meta.dirname,'..')
const has=(path)=>{try{return lstatSync(path).isFile()}catch{return false}}
const read=(path)=>JSON.parse(readFileSync(path,'utf8'))
export async function inventory(dir) {
  const boot={}
  for(const [name,digest] of [['kernel',kernel],['base.cpio',image],['qemu/qemu-system-x86_64.exe',qemu]]) {
    const path=join(dir,'.lab',name)
    try {boot[name]=!has(path)?'missing':await matches(path,digest)?'ok':'mismatch'}
    catch {boot[name]='unreadable'}
  }
  const claw=join(dir,'.claw-lab')
  const pkg=join(claw,'node_modules/openclaw')
  const runtime=has(join(claw,'node-v24.24.0-win-x64/node.exe'))
  let openclaw=false
  try {
    openclaw=has(join(pkg,'openclaw.mjs')) && read(join(pkg,'package.json')).version==='2026.12.13' &&
      !has(join(pkg,'.openclaw-lifecycle-pending'))
  }catch{}
  return {boot,runtime,openclaw}
}
export async function report() {
  const [major,minor]=process.versions.node.split('.').map(Number)
  const node=major>22 || (major===22 && minor>=13)
  const windows=process.platform==='win32'&&process.arch==='x64'
  const files=await inventory(root)
  let replay=false,plugin=false
  try {
    const capture=check(join(root,'evidence'))
    const office=await import('../office/run.mjs')
    replay=render(capture).includes(capture.id)&&office.replay().includes(office.recorded().id)
  }catch{}
  try {
    const manifest=read(join(root,'openclaw/plugin/openclaw.plugin.json'))
    plugin=manifest.id==='bellkeeper' && ['calendar','office','office_brief','dispatch','brief','status','reviews'].every(k=>
      manifest.contracts.tools.includes('bellkeeper_'+k)) && ['calendar.mjs','index.mjs','office.mjs','host.mjs'].every(p=>has(join(root,'openclaw/plugin',p)))
  }catch{}
  const next=[]
  if(!node) next.push('Use Node 22.13 or newer.')
  if(!replay||!plugin)next.push('Restore an intact source archive in a separate directory.')
  if(!windows)next.push('The bundled guest launcher requires Windows x64. Use replay on this host.')
  const bootReady=Object.values(files.boot).every(v=>v==='ok')
  if(windows&&!bootReady)next.push('Install or restore the lab with node lab/setup.mjs in a clean copy.')
  if(windows&&(!files.runtime||!files.openclaw))next.push('Install the pinned runtime with node openclaw/judge.mjs setup in a clean copy.')
  const ready=node&&replay&&windows&&bootReady&&files.runtime&&files.openclaw&&plugin
  if(ready)next.push('Test enforcement with node office/run.mjs and node judge/run.mjs --agent.')
  if(replay&&node)next.push('Replay offline with node office/run.mjs --replay and node judge/run.mjs --replay.')
  return {node,windows,plugin,replay,...files,ready,next}
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const args=process.argv.slice(2)
  if(args.some(v=>!['--json','--require-live'].includes(v))) {
    console.error('Usage: node judge/doctor.mjs [--json] [--require-live]')
    process.exitCode=2
  } else {
    const status=await report()
    if(args.includes('--json')) console.log(JSON.stringify(status))
    else {
      console.log('Bellkeeper  /  Offline inventory · no worker started')
      const show=(key,ok)=>console.log(ok?'  OK  ':'CHECK ',key)
      show('Node 22.13+',status.node)
      show('Office and bank recordings',status.replay)
      show('Plugin manifest and entry point',status.plugin)
      show('Windows x64 launcher platform',status.windows)
      show('Portable Node present',status.runtime)
      show('OpenClaw 2026.12.13 package',status.openclaw)
      for(const [key,value] of Object.entries(status.boot))show(key+' · '+value,value==='ok')
      console.log('\n'+status.next.join('\n'))
    }
    if(!status.replay||!status.node||!status.plugin||args.includes('--require-live')&&!status.ready)process.exitCode=1
  }
}
