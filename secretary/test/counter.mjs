import {launchDesk} from '../../Keumkang-Desk/Tests/fixture.mjs'
import {join,resolve} from 'node:path'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const root=resolve(import.meta.dirname,'../../.secretary')
process.env.DESK_TEST_ROOT=root
const exe=process.env.EXE||readFileSync(join(root,'latest.txt'),'utf8').trim()
const d=await launchDesk({exe})
try{
 const send=async(s,body,expected=200)=>{
  const r=await fetch(d.url.origin+'/api/clerk',{method:'POST',
   headers:{'Content-Type':'application/json','X-Desk-Instance':s.instance,Authorization:'Bearer '+d.url.hash.slice(1)},
   body:JSON.stringify({version:s.version,day:s.today,...body}),signal:AbortSignal.timeout(305000)})
  const data=await r.json()
  assert.equal(r.status,expected,data.error)
  return data
 }
 const before=await d.state()
 const reg=await send(before,{op:'plan',intent:{add:true,name:'채서영',kind:'register'}})
 assert.equal(reg.changes,1)
 await send(before,{op:'approve',confirmed:true,ticket:reg.ticket})
 const s=await d.state()
 const member=s.rows.find(x=>x.name==='채서영')
 assert.equal(member.kind,'member')
 console.log('Registration-only approval created a member.')
 const intent={name:'채서영',kind:'donate',amount:43210}
 const gift=await send(s,{op:'plan',intent})
 assert.equal(gift.changes,2)
 await send(s,{op:'approve',confirmed:true,ticket:gift.ticket})
 const done=await d.state()
 const post=done.rows.find(x=>x.kind==='ledger'&&x.link===member.id)
 assert.equal(post.amount,43210)
 assert.equal(done.rows.find(x=>x.kind==='receipt'&&x.link===member.id).receiptLines[0],post.id)
 await send(done,{op:'plan',intent},409)
 console.log('Gift reused the member, created a cash entry and receipt, and held a duplicate.')
} finally {await d.stop()}
