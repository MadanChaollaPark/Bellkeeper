import {perform} from './tasks.mjs'
// Shared by the offline desk and the trusted host. Only project() crosses into the guest.
export const desks=['welcome','services','books','outreach']
export const types=['people','events','registrations','memorials','entries','appointments']
export const todayPattern=/^\d{4}-\d{2}-\d{2}$/
export function validDate(v){
  if(typeof v!=='string'||!todayPattern.test(v)||!/^20/.test(v))return false
  const day=new Date(v+'T00:00:00Z')
  return Number.isFinite(day.getTime())&&day.toISOString().slice(0,10)===v
}
export const categories=['gift','dues','event','income','expense']
export const eventKinds=['lantern','prayer','retreat','service']
export const channels=['letter','sms','none']
export const circles=['lotus','pine','youth','guest']
export const funds=['general','building','meals','relief']
export const states=['active','paused','guest']
export const prefix={people:'P',events:'V',registrations:'R',memorials:'M',entries:'T',appointments:'A'}
export function validate(doc){
  function ok(x,why){if(!x)throw Error(why)}
  function keys(x,names){
    ok(x&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).length===names.length&&names.every(n=>Object.hasOwn(x,n)), 'schema')
  }
  keys(doc,['version','day','opening',...types])
  ok(doc.version===1&&validDate(doc.day),'day')
  const won=x=>Number.isSafeInteger(x)&&x>=0&&x<=9999999999
  ok(won(doc.opening),'amount')
  const text=(x,n)=>typeof x==='string'&&x.length<=n&&x===x.trim()&&!/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069\ufeff]/u.test(x)
  const label=x=>text(x,50)&&x.length>0
  const integer=(x,lo,hi)=>Number.isInteger(x)&&lo<=x&&x<=hi
  const people=new Map(),events=new Map(),regs=new Map(),enrolled=new Set(),refs=new Set()
  const ids=new Set()
  const clock=x=>typeof x==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(x)
  for(const type of types){
    const rows=doc[type]
    ok(Array.isArray(rows)&&rows.length<=({people:250,events:100,registrations:500,memorials:40,entries:1200,appointments:150})[type],'limit')
    for(const r of rows){
      ok(typeof r?.id==='string'&&r.id[0]===prefix[type]&&/^[A-Z]\d{4}$/.test(r.id)&&!ids.has(r.id),'id')
      ids.add(r.id)
      if(type==='people'){
        keys(r,['id','name','family','group','status','birthday','due','channel','until','contact'])
        ok(label(r.name)&&typeof r.family==='string'&&/^H\d{4}$/.test(r.family)&&circles.includes(r.group)&&states.includes(r.status),'person')
        ok(!r.birthday? r.birthday==='':validDate(r.birthday),'birthday')
        ok(won(r.due)&&(!r.due||r.status==='active'),'dues')
        ok(channels.includes(r.channel)&&text(r.contact,100)&&(r.until===''||validDate(r.until)),'contact')
        people.set(r.id,r)
      }else if(type==='events'){
        keys(r,['id','title','kind','date','time','end','capacity','fee'])
        ok(label(r.title)&&eventKinds.includes(r.kind)&&validDate(r.date)&&validDate(r.end)&&r.date<=r.end&&clock(r.time),'event')
        ok(integer(r.capacity,1,9999)&&won(r.fee),'capacity')
        events.set(r.id,r)
      }else if(type==='registrations'){
        keys(r,['id','person','event','seat','prayer','status',...(Object.hasOwn(r,'attended')?['attended']:[])])
        const e=events.get(r.event)
        ok(e&&people.has(r.person)&&['active','cancelled'].includes(r.status)&&text(r.prayer,180),'registration')
        if(Object.hasOwn(r,'attended'))ok(r.attended===true&&r.status==='active'&&e.date<=doc.day,'attendance')
        ok(integer(r.seat,0,e.kind==='lantern'?e.capacity:0),'seat')
        const pair=r.event+'-'+r.person
        if(r.status==='active'){
          ok(!enrolled.has(pair),'duplicate')
          enrolled.add(pair)
        }
        regs.set(r.id,r)
      }else if(type==='memorials'){
        keys(r,['id','person','name','relation','date','time'])
        ok(people.has(r.person)&&label(r.name)&&label(r.relation)&&validDate(r.date)&&clock(r.time)&&r.date<=doc.day,'memorial')
      }else if(type==='appointments'){
        keys(r,['id','title','date','time'])
        ok(label(r.title)&&validDate(r.date)&&clock(r.time),'appointment')
      }else{
        keys(r,['id','date','kind','person','registration','period','amount','fund','reference','void'])
        ok(categories.includes(r.kind)&&validDate(r.date)&&r.date<=doc.day&&won(r.amount)&&r.amount>0&&funds.includes(r.fund)&&typeof r.void==='boolean','entry')
        ok(typeof r.reference==='string'&&/^[A-Za-z0-9][A-Za-z0-9._-]{2,39}$/.test(r.reference)&&!refs.has(r.reference),'reference')
        refs.add(r.reference)
        ok(['dues','event'].includes(r.kind)?people.has(r.person):r.kind==='gift'?r.person===''||people.has(r.person):r.person==='','payer')
        ok(r.kind==='event'?regs.get(r.registration)?.person===r.person:r.registration==='','registration')
        ok(r.kind==='dues'?typeof r.period==='string'&&r.period.length===7&&validDate(r.period+'-01'):r.period==='','period')
      }
    }
  }
  if(doc.registrations.some(x=>x.attended)){
    const slots=perform('services',serviceOrder(doc)).assignments
    for(const x of slots)if(doc.registrations[x.index].attended)ok(!x.reason||x.reason==='ended','attendance')
  }
  return doc
}

function serviceOrder({day,events,registrations,memorials,appointments}){
  const v=new Map(events.map((e,i)=>[e.id,i]))
  return {day,events:events.map(({date,time,end,capacity,kind})=>({date,time,end,capacity,kind})),
    registrations:registrations.map(x=>({event:v.get(x.event),seat:x.seat,active:x.status==='active',hasPrayer:!!x.prayer})),
    memorials:memorials.map(({date,time})=>({date,time})),appointments:appointments.map(({date,time})=>({date,time}))}
}

// The host maps local identifiers to ordinals. No names, file paths, free text,
// contact values or original payment references are part of any work order.
export function project(doc){
  const {people,events,registrations,entries,day,opening}=validate(doc)
  const index=rows=>new Map(rows.map((r,i)=>[r.id,i]))
  const p=index(people),v=index(events),r=index(registrations)
  const families=[...new Set(people.map(x=>x.family))]
  const contactKey=x=>x.channel+'|'+(x.channel==='sms'?x.contact.normalize('NFKC').replace(/[\s().-]+/g,''):x.contact.normalize('NFKC').replace(/\s+/g,'')).toLowerCase()
  const channelsSeen=[...new Set(people.map(x=>contactKey(x)))]
  const outreach=people.map(x=>({active:x.status==='active',channel:x.channel,until:x.until,hasContact:contactKey(x).length>x.channel.length+1,
    recipient:channelsSeen.indexOf(contactKey(x)),family:families.indexOf(x.family)}))
  const services=serviceOrder(doc)
  // Do not bill people awaiting a place or a number. Keep past payments
  // in the books even if a reservation is subsequently cancelled.
  const pending=new Set(perform('services',services).assignments
    .filter(a=>['wait','collision'].includes(a.reason)).map(a=>a.index))
  return {
    welcome:{day,roster:people.map(x=>({family:families.indexOf(x.family),group:x.group,status:x.status,birthday:x.birthday}))},
    services,
    books:{day,opening,dues:people.map(x=>x.due),fees:registrations.map((x,i)=>x.status==='active'&&!pending.has(i)?events[v.get(x.event)].fee:0),
      rows:entries.map(x=>({date:x.date,amount:x.amount,fund:x.fund,kind:x.kind,person:p.get(x.person)??-1,registration:r.get(x.registration)??-1,period:x.period,void:x.void}))},
    outreach:{day,preferences:outreach}
  }
}

export function decode(raw){
  let keys=0
  const doc=JSON.parse(raw,(_,v)=>{
    if(v&&typeof v==='object'&&!Array.isArray(v))keys+=Object.keys(v).length
    return v
  })
  // Count object separators outside quoted strings and reject rounded numeric cells.
  const plain=raw.replace(/"(?:[^"\\]|\\.)*"/g,'""')
  if((plain.match(/:/g)||[]).length!==keys||/[.eE+-]/.test(plain.replaceAll('true','').replaceAll('false','')))throw Error('schema')
  return validate(doc)
}

// Keep every active gift in original entry order. An internal reference is not
// a bank transfer ID. Unknown references remain blank for manual review.
export function giftRows(doc){
  return validate(doc).entries.filter(x=>!x.void&&x.kind==='gift').map((x,i)=>({
    row:'L'+String(i+1).padStart(3,'0'),entry:x.id,date:x.date,amount:x.amount,
    ref:/^TX-[0-9]{6}$/.test(x.reference)?x.reference:''
  }))
}
export function giftCsv(doc){
  return '기장일자,금액,거래번호,신도명,비고\n'+giftRows(doc).map(x=>[x.date,x.amount,x.ref,'',''].join(',')+'\n').join('')
}
