// Exercise all six office limits at once, through the registered OpenClaw command.
import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {spawnSync} from 'node:child_process'
import {workspace,copyTree,root} from '../live/workspace.mjs'
import {sample} from '../office/sample.mjs'
import {project,types} from '../office/model.mjs'
import {verify} from '../office/proof.mjs'
import assert from 'node:assert/strict'
const work=workspace()
for(const f of readdirSync(join(root,'office')))if(!existsSync(join(work,'office',f)))copyTree(join(root,'office',f),join(work,'office',f))
const local=join(work,'.claw-lab')
mkdirSync(join(local,'inbox'))
const doc=sample()
const make=(n,f)=>Array.from({length:n},(_,i)=>f(i))
const id=(k,i)=>k+String(i+1).padStart(4,'0')
doc.people=make(250,i=>({...doc.people[0],id:id('P',i),family:id('H',i),contact:'SYNTHETIC-'+i,name:'연꽃-'+i}))
doc.events=make(100,i=>({...doc.events[1],id:id('V',i),capacity:5}))
doc.registrations=make(500,i=>({...doc.registrations[1],id:id('R',i),event:id('V',Math.floor(i/5)),person:id('P',i%250),prayer:'모의 기도문'}))
doc.entries=make(1200,i=>({...doc.entries[0],id:id('T',i),person:id('P',i%250),reference:'TEST-'+i}))
doc.memorials=make(40,i=>({...doc.memorials[0],id:id('M',i),person:id('P',i)}))
doc.appointments=make(150,i=>({...doc.appointments[0],id:id('A',i)}))
writeFileSync(join(local,'inbox','office.json'),JSON.stringify(doc),{flag:'wx'})
const counts=Object.fromEntries(types.map(k=>[k,doc[k].length]))
function cli(args){
  const r=spawnSync(process.execPath,args,{cwd:work,windowsHide:true,encoding:'utf8',timeout:900000})
  if(r.status)throw Error('Protected capacity check failed.')
  return r.stdout
}
const started=performance.now()
const scan=JSON.parse(cli(['openclaw/judge.mjs','--offline','office','scan']))
assert.deepEqual(scan.counts,counts)
const log=cli(['office/run.mjs','--batch',scan.fingerprint])
const match=log.match(/^Run ([a-f0-9]{16}) · awaiting-review$/m)
const state=JSON.parse(readFileSync(join(local,'office','cases',match[1]+'.json')))
const checks=verify(project(doc),state.capture,state.nonce)
const [w,s,b,m]=state.capture.proof.jobs.map(j=>j.worker.report)
assert.equal(w.active,250);assert.equal(s.schedule.length,570)
assert.equal(s.rolls.flatMap(r=>r.ready).length,500)
assert.equal(b.received,120000000);assert.equal(b.feesLeft,15000000)
assert.equal(m.candidates.length,250)
assert.doesNotMatch(JSON.stringify(state),/모의|연꽃|SYNTHETIC-|TEST-/)
console.log(JSON.stringify({counts,total:Object.values(counts).reduce((a,b)=>a+b),checks,elapsedMs:Math.round(performance.now()-started)}))
