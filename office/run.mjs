import {mkdirSync,readFileSync,mkdtempSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {sha} from './boundary.mjs'
import {sample} from './sample.mjs'
import {openCase} from './session.mjs'
import {render} from './render.mjs'
import {directory,isId} from '../openclaw/plugin/guard.mjs'
const root=resolve(import.meta.dirname,'..')
export const exampleHash='3cf8adba14e3fe19bb9956bbfd7effc3b9e5753c3fe4da13885356df00d3b0c5'
export function recorded(){
  const raw=readFileSync(join(root,'office/example.json'))
  assert.equal(sha(raw),exampleHash)
  return JSON.parse(raw)
}
export const replay=()=>render(sample(),recorded())
function cli(...args){
  const run=spawnSync(process.execPath,['openclaw/judge.mjs','--offline','office',...args],{
    cwd:root,windowsHide:true,timeout:850000,encoding:'utf8',maxBuffer:1024**2})
  assert.ok(run.status===0)
  return JSON.parse(run.stdout)
}
function main(args){
  const [flag,value]=args
  const live=!flag || flag==='--batch'
  if(!(!flag||args.length===1&&flag==='--replay'||args.length===2&&(
    flag==='--batch'&&/^[a-f0-9]{64}$/.test(value)||flag==='--resume'&&isId(value)))) {
    console.error('Usage: node office/run.mjs [--replay | --resume ID | --batch FINGERPRINT]')
    process.exitCode=2
    return
  }
  let html,id
  if(flag==='--replay'){
    html=replay()
    id='recorded'
    console.log('Recorded temple office · checked offline · no guest started')
  }else{
    if(live)console.log('OpenClaw · four office workers · NVIDIA OpenShell · no network adapter')
    const result=!flag?cli('demo'):flag==='--batch'?cli('compare',value):cli('status',value)
    id=result.id
    assert.ok(isId(id))
    const {doc,s,checks}=openCase(id)
    assert.equal(result.phase,s.phase)
    for(const key of Object.keys(checks))assert.equal(checks[key],result[key])
    if(!flag)assert.ok(result.reuseBlocked)
    html=render(doc,s,live?'fresh':'reopened')
    console.log('Run',id,'·',s.phase)
    for(const {worker:w} of s.capture.proof.jobs){
      const denied=Object.values(w.probes).filter(x=>x.code==='EACCES').length
      console.log(w.role.padEnd(11),'read own input ·',denied,'EACCES · report verified')
    }
    console.log('Ledger and outbox unchanged. No posting or messages.')
    if(!flag)console.log('One permission consumed. Reuse rejected. Review counts',JSON.stringify(result.summary))
  }
  const folder=directory(join(root,'.bellkeeper'),true)
  const dir=mkdtempSync(join(folder,'office-'+id+'-'))
  const path=join(dir,'index.html')
  writeFileSync(path,html,{flag:'wx',mode:0o600})
  console.log('Open locally. Operator HTML includes private fields.')
  console.log(path)
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{main(process.argv.slice(2))}catch{
    console.error('Office stopped. Check the recording or local case, source fingerprint, lab and OpenClaw installation. No fallback.')
    process.exitCode=1
  }
}
