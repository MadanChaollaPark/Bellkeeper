import {validate,types} from './model.mjs'

// These reports stay in the operator's tab. No worker receives the attendance register.
export function blank(day){
  return validate({version:1,day,opening:0,...Object.fromEntries(types.map(k=>[k,[]]))})
}
export function moneyByMonth(doc){
  validate(doc)
  const totals=new Map()
  const group=k=>{
    if(!totals.has(k))totals.set(k,{month:k,gift:0,dues:0,event:0,income:0,expense:0,count:0})
    return totals.get(k)
  }
  group(doc.day.slice(0,7))
  for(const x of doc.entries){
    if(x.void)continue
    const row=group(x.date.slice(0,7))
    row[x.kind]+=x.amount
    row.count++
  }
  let closing=doc.opening
  return [...totals.keys()].sort().map(k=>{
    const x=totals.get(k)
    const received=x.gift+x.dues+x.event+x.income,opening=closing
    closing+=received-x.expense
    return {...x,opening,received,closing}
  })
}
export function proofChanges(original,current){
  const changes=[]
  for(const type of types){
    const old=new Map(original[type].map(r=>[r.id,r]))
    const ids=new Set(current[type].map(r=>r.id))
    for(const r of current[type]){
      const before=old.get(r.id)
      if(!before)changes.push({type,id:r.id,action:'added'})
      else{
        const fields=[...new Set([...Object.keys(before),...Object.keys(r)])].filter(k=>before[k]!==r[k])
        if(fields.length)changes.push({type,id:r.id,action:'edited',fields})
      }
    }
    for(const id of old.keys())if(!ids.has(id))changes.push({type,id,action:'removed'})
  }
  for(const field of ['opening','day'])if(original[field]!==current[field])changes.push({type:'settings',id:'—',action:'edited',fields:[field]})
  return changes
}

// Generic reminders. Temple office hours use Korean local time (UTC+9).
export function calendarFile(slots,stamp=new Date(),scope=crypto.randomUUID()){
  if(!slots.length||!/^[a-f0-9-]{8,36}$/.test(scope))throw Error('calendar')
  const format=d=>d.toISOString().replace(/[-:]/g,'').split('.')[0]+'Z'
  const out=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Bellkeeper//Office drafts//EN','CALSCALE:GREGORIAN']
  for(const [i,x] of slots.entries()){
    const summary=({appointment:'Office appointment',memorial:'Memorial service',event:'Temple event'})[x.type]
    if(!summary||typeof summary!=='string')throw Error('calendar')
    const start=new Date(x.date+'T'+x.time+':00+09:00')
    out.push('BEGIN:VEVENT','UID:'+scope+'-'+i+'@bellkeeper.invalid','DTSTAMP:'+format(stamp),
      'DTSTART:'+format(start),'SUMMARY:'+summary,'CLASS:PRIVATE','STATUS:TENTATIVE','END:VEVENT')
  }
  return [...out,'END:VCALENDAR',''].join('\r\n')
}
