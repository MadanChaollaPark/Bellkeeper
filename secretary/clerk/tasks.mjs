// Only numeric inventory, amount and household counts cross into the guest.
import assert from 'node:assert/strict'
export function perform(role, task) {
  assert.equal(role, 'clerk')
  assert.deepEqual(Object.keys(task).sort(), ['amount','count','existing','fee','kind','members','occupied','start','stop'])
  const {kind,count,members,existing,amount,fee,start,stop,occupied}=task
  const integer=(v,low,high)=>assert.ok(Number.isSafeInteger(v)&&v>=low&&v<=high)
  assert.ok(['reserve','settle','donate','register'].includes(kind))
  integer(amount,0,9999999999)
  integer(fee,0,9999999999)
  integer(members,1,2)
  integer(existing,0,members)
  assert.ok(Array.isArray(occupied))
  const lines=[]
  if(kind==='reserve'){
    integer(count,1,8)
    integer(start,1,999999)
    integer(stop,start,Math.min(start+999,999999))
    integer(fee,1,9999999999)
    for(const n of occupied)integer(n,start,stop)
    const used=new Set(occupied)
    assert.equal(used.size,occupied.length)
    for(let slot=start;slot<=stop&&lines.length<count;slot++){
      if(used.has(slot))continue
      const paid=Math.max(0,Math.min(fee,amount-lines.length*fee))
      lines.push({slot,charge:fee,paid})
    }
    assert.equal(lines.length,count)
    assert.ok(amount<=fee*count)
  }else{
    assert.ok(!start&&!stop&&!count&&!occupied.length)
    if(kind==='register')assert.ok(amount===0&&fee===0&&existing<members)
    if(kind==='settle')assert.ok(amount>0&&amount<=fee&&existing===1&&members===1)
    if(kind==='donate')assert.ok(amount>0&&fee===0)
    if(amount)lines.push({slot:0,charge:kind==='settle'?fee:amount,paid:amount})
  }
  const due=lines.reduce((n,l)=>n+l.charge-l.paid,0)
  assert.equal(lines.reduce((n,l)=>n+l.paid,0),amount)
  return {create:members-existing,lines,due,receipt:amount}
}
