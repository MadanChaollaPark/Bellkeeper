import {launchDesk} from '../../Keumkang-Desk/Tests/fixture.mjs'
import {join,resolve} from 'node:path'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'
const root=resolve(import.meta.dirname,'../..','.secretary')
process.env.DESK_TEST_ROOT=root
const exe=process.env.EXE||readFileSync(join(root,'latest.txt'),'utf8').trim()
let d=await launchDesk({exe})
const folder=d.folder
const intent={kind:'reserve',name:'John Kim',spouse:'Mina Park',add:true,count:2,amount:200000}
const request=(s,action)=>({version:s.version,day:s.today,...action})
async function send(s,action,status=200){
  const r=await fetch(d.url.origin+'/api/clerk',{method:'POST',headers:{Authorization:'Bearer '+d.url.hash.slice(1),'X-Desk-Instance':s.instance,'Content-Type':'application/json'},body:JSON.stringify(request(s,action)),signal:AbortSignal.timeout(305000)})
  const data=await r.json()
  assert.equal(r.status,status,data.error||'unexpected success')
  return data
}
try {
  let s=await d.state()
  const before=s.rows
  const plan=(body,status)=>send(s,{op:'plan',intent:body},status)
  await plan({...intent,amount:200001},400)
  await plan({...intent,spouse:'John Kim'},409)
  await plan({...intent,kind:'delete'},400)
  await plan({...intent,sql:'unrecognized'},400)
  await plan({...intent,add:false},400)
  await send(s,{op:'approve',ticket:'no',confirmed:true},409)
  await send(s,{op:'plan',intent,version:s.version-1},409)
  assert.deepEqual((await d.state()).rows,before)
  console.log('Rejected invalid and unauthorized requests. Planning in OpenShell.')
  const p=await plan(intent)
  assert.equal(p.changes,7)
  assert.equal(p.proof.plan.due,0)
  assert.deepEqual(p.proof.plan.lines.map(l=>l.slot),[1,2])
  assert.equal(p.proof.plan.receipt,200000)
  assert.equal(p.proof.probes.length,3)
  assert.doesNotMatch(JSON.stringify(p.proof),/John|Kim|Mina|Park/)
  assert.deepEqual((await d.state()).rows,before)
  const yes={op:'approve',ticket:p.ticket,confirmed:true}
  await send(s,{...yes,amount:4},400)
  const r=await send(s,yes)
  await send(s,yes,409)
  assert.equal(r.version,s.version+7)
  const saved=await d.state()
  const created=saved.rows.filter(row=>row.rev>s.version)
  assert.equal(created.length,7)
  const [head,spouse,a,first,b,second,receipt]=created.sort((x,y)=>x.rev-y.rev)
  assert.equal(head.name,'John Kim')
  assert.equal(spouse.link,head.id)
  assert.equal(spouse.name,'Mina Park')
  for(const [row,payment] of [[a,first],[b,second]]){
    assert.equal(row.kind,'request')
    assert.deepEqual(row.participants,[head.id,spouse.id])
    assert.equal(row.amount,100000)
    assert.equal(payment.requestId,row.id)
    assert.equal(payment.amount,100000)
    assert.equal(payment.method,'현금')
  }
  assert.deepEqual(receipt.receiptLines,[first.id,second.id])
  assert.equal(receipt.amount,200000)
  console.log('Atomic save and duplicate approval protection passed',r.items.map(x=>x.code))
  await d.stop()
  d=await launchDesk({folder,exe})
  s=await d.state()
  const byRev=rows=>[...rows].sort((x,y)=>x.rev-y.rev)
  assert.deepEqual(byRev(s.rows),byRev(saved.rows))
  await plan(intent,409)
  await plan({...intent,name:'Mina Park',spouse:null},409)
  await plan({kind:'settle',reference:a.code,amount:1},409)
  console.log('Restart, durable native records, full receipt links and duplicate household checks passed')
  if(process.env.EXTENDED){
    const newOne={...intent,name:'Iris Jin',spouse:null,count:1,amount:30000}
    const wait=plan(newOne,409)
    await delay(5000)
    await d.save({kind:'member',name:'Midrun Change'})
    await wait
    assert.equal((await d.state()).version,s.version+1)
    s=await d.state()
    console.log('A mid-run edit invalidated the proposal.')
    const other=await plan(newOne)
    assert.equal(other.proof.plan.lines[0].slot,3)
    assert.equal(other.proof.plan.due,70000)
    await send(s,{op:'cancel',ticket:other.ticket})
    await send(s,{op:'approve',ticket:other.ticket,confirmed:true},409)
    assert.equal((await d.state()).version,s.version)
    console.log('Partial payment, occupied slots, cancellation and blocked replay passed.')
    const pay=await plan({kind:'settle',reference:'R000002',amount:30000})
    assert.equal(pay.proof.plan.due,70000)
    await send(s,{op:'approve',ticket:pay.ticket,confirmed:true})
    assert.equal((await d.state()).version,s.version+2)
    console.log('Native outstanding request payment and receipt passed.')
  }
} finally { await d.stop() }
