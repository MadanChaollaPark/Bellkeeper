import {spawnSync} from 'node:child_process'
import {chmodSync,chownSync,readFileSync,mkdirSync,lstatSync,truncateSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {uid,roles,targets,writable,pathFor,sandboxHash,inspect,sha,policy} from './task/boundary.mjs'
const sandbox='/usr/bin/openshell-sandbox',node='/usr/bin/node'
const digest=path=>sha(readFileSync(path))
const root='/bellkeeper'
process.chdir(root)
assert.equal(process.getuid(),0)
assert.equal(digest(sandbox),sandboxHash)
const run=(bin,args)=>{
  const r=spawnSync(bin,args,{cwd:root,timeout:60000,encoding:'utf8',killSignal:'SIGKILL',
    env:{PATH:'/usr/bin:/bin',HOME:'/sandbox',LANG:'C',TOKIO_WORKER_THREADS:'2'}})
  if(r.status!==0){console.error('Office subprocess stopped',r.status,r.stderr?.slice(-650));throw Error('Office subprocess failed')}
  return r.stdout
}
for(const folder of ['.','task','input'])chmodSync(folder,0o755)
mkdirSync('output',{mode:0o755})
mkdirSync('/etc/openshell',{recursive:true})
const before={},ids={}
for(const name of targets){
  chmodSync(pathFor(name),writable(name)?0o666:0o644)
  before[name]=digest(pathFor(name))
  ids[name]=inspect(name)
}
const control=JSON.parse(run(node,['control.mjs']))
for(const name of targets){
  const t=control.targets[name]
  assert.equal(t.id,ids[name])
  if(writable(name)){
    assert.equal(t.written,1)
    const raw=readFileSync(pathFor(name))
    assert.equal(raw.at(-1),33)
    truncateSync(pathFor(name),raw.length-1)
  }else assert.equal(t.read,before[name])
  assert.equal(digest(pathFor(name)),before[name])
}
const jobs=[]
for(const role of roles){
  const file='/etc/openshell/policy.yaml'
  writeFileSync(file,policy(role))
  const output='output/'+role
  mkdirSync(output,{mode:0o700})
  chownSync(output,uid,uid)
  run(sandbox,['--mode=process','--policy-rules',root+'/policy.rego','--policy-data',file,'--workdir',root+'/task','--timeout','45','--',node,root+'/task/worker.mjs',role])
  const result=output+'/result.json'
  const st=lstatSync(result)
  assert.ok(st.isFile()&&st.uid===uid&&st.nlink===1&&st.size<=300*1024)
  const worker=JSON.parse(readFileSync(result))
  assert.equal(worker.role,role)
  for(const name of targets){
    assert.equal(inspect(name),ids[name])
    assert.equal(digest(pathFor(name)),before[name])
    const expected=name===role?control.targets[name]:{id:ids[name],code:'EACCES'}
    assert.deepEqual(worker.probes[name],expected)
  }
  jobs.push({policy:digest(file),worker})
}
const after=Object.fromEntries(targets.map(n=>[n,digest(pathFor(n))]))
console.log('BELLKEEPER_RESULT='+JSON.stringify({sandboxHash,rules:digest('policy.rego'),before,after,control,jobs}))
