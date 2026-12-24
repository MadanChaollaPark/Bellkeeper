// Deterministic, single-purpose calculations. No identifiers outside the input slice.
const plus=(day,n)=>new Date(Date.parse(day+'T00:00:00Z')+86400000*n).toISOString().slice(0,10)
function welcome({day,roster}){
  const families=[],birthdays=[],groups={}
  let active=0
  roster.forEach(({family,status,group,birthday},i)=>{
    ;(families[family]??=[]).push(i)
    ;(groups[group]??=[]).push(i)
    if(status!=='active')return
    active++
    if(birthday>=day&&birthday<=plus(day,30))birthdays.push(i)
  })
  birthdays.sort((a,b)=>roster[a].birthday.localeCompare(roster[b].birthday)||a-b)
  return {active,families,groups,birthdays}
}

function services({day,events,registrations,memorials,appointments}){
  const schedule=[],expiring=[],assignments=[],conflicts=[]
  const rolls=events.map((e,i)=>{
    schedule.push({date:e.date,time:e.time,type:'event',index:i})
    if(e.end>=day&&e.end<=plus(day,14))expiring.push(i)
    const members=registrations.flatMap((r,j)=>r.event===i&&r.active?[j]:[])
    const used=new Set(),held=[],waiting=[],ready=[]
    for(const j of members){
      const n=registrations[j].seat
      if(n&&used.has(n))held.push(j)
      if(n)used.add(n)
    }
    const collisions=new Set(held.map(j=>registrations[j].seat))
    let next=1
    let available=e.capacity-members.filter(j=>registrations[j].seat).length
    for(const j of members){
      const {seat,hasPrayer}=registrations[j]
      let number=seat,reason=''
      if(collisions.has(seat))reason='collision'
      else if(!seat&&available<=0)reason='wait'
      else {
        if(!seat){
          available--
          if(e.kind==='lantern'){
            while(used.has(next))next++
            number=next++
          }
        }
        if(!hasPrayer&&['lantern','prayer'].includes(e.kind))reason='missingPrayer'
        if(e.end<day)reason='ended'
      }
      if(reason==='wait')waiting.push(j)
      if(!reason)ready.push(j)
      assignments.push({index:j,number,reason})
    }
    return {members,ready,waiting,free:Math.max(0,available)}
  })
  memorials.forEach(({date,time},index)=>{
    for(const rite of [7,14,21,28,35,42,49,100]){
      schedule.push({date:plus(date,rite-1),time,type:'memorial',index,rite})
    }
  })
  appointments.forEach(({date,time},index)=>schedule.push({date,time,type:'appointment',index}))
  schedule.sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time))
  const slots=new Map()
  for(const [i,x] of schedule.entries())if(x.date>=day){
    const key=x.date+' '+x.time
    if(!slots.has(key))slots.set(key,[])
    slots.get(key).push(i)
  }
  for(const values of slots.values())if(values.length>1)conflicts.push(values)
  return {schedule,conflicts,expiring,rolls,assignments}
}

function books({day,opening,dues,fees,rows}){
  let received=0,spent=0,monthIn=0,monthOut=0
  const month=day.slice(0,7)
  const track=due=>({due,paid:0,balance:due})
  const memberships=dues.map(track),enrollments=fees.map(track)
  const statements=dues.map(()=>({total:0,items:[]})),byFund={},anonymous=[]
  for(const [index,x] of rows.entries()){
    if(x.void)continue
    const delta=x.kind==='expense'?-x.amount:x.amount
    if(delta>0)received+=delta
    else spent-=delta
    if(x.date.startsWith(month)){
      if(delta>0)monthIn+=delta
      else monthOut-=delta
    }
    const bucket=byFund[x.fund]??={income:0,expense:0}
    if(delta>0)bucket.income+=delta
    else bucket.expense-=delta
    const account=x.kind==='event'?enrollments[x.registration]:x.kind==='dues'&&x.period===month?memberships[x.person]:null
    if(account){account.paid+=x.amount;account.balance-=x.amount}
    if(x.kind==='gift'&&x.date.slice(0,4)===day.slice(0,4)){
      if(x.person<0)anonymous.push(index)
      else {
        statements[x.person].total+=x.amount
        statements[x.person].items.push(index)
      }
    }
  }
  const pending=a=>a.reduce((s,x)=>s+Math.max(x.balance,0),0)
  return {received,spent,closing:opening+received-spent,monthIn,monthOut,byFund,statements,anonymous,
    memberships,enrollments,duesLeft:pending(memberships),feesLeft:pending(enrollments)}
}

function outreach({day,preferences}){
  const deliveredTo=new Set(),households=new Set()
  const candidates=[],suppressed=[]
  for(const [i,p] of preferences.entries()){
    let reason=''
    if(!p.active)reason='inactive'
    else if(p.channel==='none')reason='noPermission'
    else if(!p.until||p.until<day)reason='expired'
    else if(!p.hasContact)reason='noContact'
    else if(deliveredTo.has(p.recipient))reason='repeat'
    else if(p.channel==='letter'&&households.has(p.family))reason='household'
    if(reason){suppressed.push({index:i,reason});continue}
    if(p.channel==='letter')households.add(p.family)
    deliveredTo.add(p.recipient)
    candidates.push({index:i,channel:p.channel})
  }
  return {candidates,suppressed}
}
export function perform(role,input){
  return ({welcome,services,books,outreach})[role](input)
}
