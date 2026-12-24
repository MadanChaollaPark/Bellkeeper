import {openBackup,sealBackup,maxBackup} from './backup.mjs'
import {lunarLookup,nextAnniversary} from '../openclaw/plugin/calendar.mjs'
import {doorPage,issueDoor,reviewDoor} from './door.mjs'
import {volunteerTemplate} from './render.mjs'
import {appendSheets,template} from './sheets.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {tmpdir} from 'node:os'
import {sample} from './sample.mjs'
import {decode,desks,validate,project,giftRows,giftCsv} from './model.mjs'
import {perform} from './tasks.mjs'
import {blank,moneyByMonth,calendarFile,proofChanges} from './journal.mjs'
import {recorded,replay} from './run.mjs'
import {verify} from './proof.mjs'
import {render} from './render.mjs'
import {scan} from '../openclaw/imports.mjs'
import {reconcile} from '../core/index.mjs'
import {isDeepStrictEqual as equal} from 'node:util'

function calc(doc){
  const plan=project(doc)
  return Object.fromEntries(desks.map(k=>[k,perform(k,plan[k])]))
}
test('recorded day agrees with every recomputed result and live probe',()=>{
  const {capture,nonce,response}=recorded()
  const d=sample()
  assert.deepEqual(verify(project(d),capture,nonce),{workers:4,allowed:4,denials:24,unchanged:true})
  assert.deepEqual(response.summary,{households:8,birthdays:4,serviceHolds:2,calendarClashes:1,balances:9,drafts:3,suppressed:6})
  assert.equal(response.reuseBlocked,true)
  assert.doesNotMatch(JSON.stringify(capture),/TX-|SAMPLE-|receipt|permit|[가-힣]/)
  assert.equal(replay(),replay())
})
test('rejects altered probes, identity, writes, policy, source, result and nonce',()=>{
  const {capture,nonce}=recorded()
  for(const mutate of [
    p=>p.control.uid=0,p=>p.control.targets.ledger.written=0,p=>p.jobs[2].worker.report.closing++,
    p=>p.jobs[0].worker.probes.outbox.code='ENOENT',p=>p.jobs.pop(),p=>p.jobs[1].policy=p.jobs[0].policy,
    p=>p.after.ledger=p.before.directory,p=>p.control.targets.books.id=p.control.targets.directory.id,
    p=>p.jobs[0].worker.probes.ledger.id='1/2',p=>p.jobs[0].worker.probes.welcome.read='',
    p=>p.jobs[0].worker.report.name='do not disclose'
  ]){
    const c=structuredClone(capture); mutate(c.proof)
    assert.throws(()=>verify(project(sample()),c,nonce))
  }
  assert.throws(()=>verify(project(sample()),capture,'0'.repeat(32)))
  assert.throws(()=>verify(project(sample()),{...capture,files:{}},nonce))
  const updated=sample();updated.entries[0].amount++
  assert.throws(()=>render(updated,recorded()))
})
test('strict source schema rejects duplicate keys, malformed amounts, orphaned links and control characters',()=>{
  const raw=JSON.stringify(sample())
  assert.deepEqual(decode(raw),sample())
  for(const bad of [raw.replace('"day"', '"day":"2026-12-22","day"'),raw.replace('250000','25e4'),raw.replace('250000','250000.0')])assert.throws(()=>decode(bad))
  for(const mutate of [
    d=>d.people[0].name='\u202ealias',d=>d.registrations[0].event='V0008',d=>d.people[0].contact='a\nb',
    d=>d.registrations[0].person='P0003',d=>d.entries[0].amount=0,d=>d.entries[0].amount=1.25,
    d=>d.entries[1].reference=d.entries[0].reference,d=>d.appointments[0].time='24:00',d=>d.day='2026-02-29',
    d=>d.people=Array(251).fill(d.people[0]),d=>d.entries[7].person='P0004',d=>d.entries[0].unknown=true,
    d=>d.memorials[0].date='2026-12-24',d=>d.events[1].end='2025-01-01',d=>d.people[0].status='guest'
  ]){
    const d=sample()
    mutate(d)
    assert.throws(()=>validate(d))
  }
})
test('empty office starts safely, rollover uses the explicit observed birthday date',()=>{
  const d=blank('2028-02-28')
  assert.equal(calc(d).books.closing,0)
  d.people=[{...sample().people[0],birthday:'2028-02-29'}]
  assert.deepEqual(calc(d).welcome.birthdays,[0])
  d.day='2028-03-01'
  assert.deepEqual(calc(d).welcome.birthdays,[])
  assert.deepEqual(calc(sample()).welcome.birthdays,[0,3,1,7])
})
test('a private alias, prayer, title, relationship or internal slip change leaves four work orders identical',()=>{
  const d=sample(),first=project(d)
  d.people[0].name='Do not export'
  d.registrations[0].prayer='Private'
  d.appointments[0].title='Private'
  d.events[0].title='Private'
  d.memorials[0].name=d.memorials[0].relation='Private'
  d.entries[0].reference='NO-EXPORT'
  assert.deepEqual(project(d),first)
  assert.doesNotMatch(JSON.stringify(first),/P000|V000|R000|TX-|TEST-|SAMPLE-|[가-힣]/)
  for(const [only,change] of [
    ['outreach',x=>x.people[2].until=''],['services',x=>x.appointments[0].time='10:30'],
    ['books',x=>x.entries[9].void=true],['welcome',x=>x.people[0].birthday='']
  ]){
    const copy=structuredClone(d);change(copy)
    assert.deepEqual(desks.filter(k=>!equal(first[k],project(copy)[k])),[only])
  }
})
test('day seven counts the date of death, rites cross a year, moving an appointment clears both flags',()=>{
  const d=sample(),s=calc(d).services
  assert.equal(s.conflicts.length,1)
  const list=s.schedule.filter(x=>x.type==='memorial')
  assert.deepEqual(list.map(x=>x.rite),[7,14,21,28,35,42,49,100])
  assert.deepEqual([list[0].date,list[6].date,list[7].date],['2026-12-23','2027-02-03','2027-03-26'])
  d.appointments[0].time='11:00'
  assert.deepEqual(calc(d).services.conflicts,[])
})
test('number collisions and waiting have no fees, past payments survive cancellation, next in line advances',()=>{
  const d=sample(),first=calc(d)
  assert.deepEqual(first.services.assignments.slice(0,5).map(x=>x.number),[2,1,3,4,0])
  assert.equal(first.services.assignments[3].reason,'missingPrayer')
  assert.equal(first.books.enrollments[4].due,0)
  d.registrations[1].seat=2
  const held=calc(d)
  assert.deepEqual(held.services.assignments.slice(0,2).map(x=>x.reason),['collision','collision'])
  assert.equal(held.books.enrollments[0].due,0)
  d.registrations[0].status='cancelled'
  const advanced=calc(d)
  assert.equal(advanced.books.enrollments[0].balance,-50000)
  assert.equal(advanced.books.enrollments[4].due,50000)
  assert.equal(advanced.services.rolls[0].waiting.length,0)
})
test('attendance stays local and cannot move to future, cancelled or held records',()=>{
  const d=sample()
  d.registrations[5].attended=true
  assert.deepEqual(project(d),project(sample()))
  assert.deepEqual(decode(JSON.stringify(d)),d)
  assert.deepEqual(proofChanges(sample(),d),[{type:'registrations',id:'R0006',action:'edited',fields:['attended']}])
  d.registrations[5].status='cancelled'
  assert.throws(()=>validate(d))
  d.registrations[5].status='active'
  d.registrations[4].attended=true
  assert.throws(()=>validate(d))
  d.day='2026-12-24'
  assert.throws(()=>validate(d))
})
test('consent, shared addresses, normalized SMS destination and month end',()=>{
  const d=sample()
  d.people[5].contact='ＴＥＳＴ ０３'
  const first=calc(d).outreach
  assert.deepEqual(first.candidates.map(x=>x.index),[0,2,8])
  assert.deepEqual(first.suppressed.map(x=>x.reason),['household','expired','inactive','repeat','inactive','noPermission'])
  d.day='2027-01-01'
  d.people[5].contact='---'
  const later=calc(d)
  assert.deepEqual(later.outreach.candidates,[{index:0,channel:'letter'}])
  assert.equal(later.outreach.suppressed.find(x=>x.index===5).reason,'noContact')
  assert.equal(later.books.statements[0].total,0)
  assert.equal(later.books.duesLeft,160000)
})
test('partial dues and overpayments stay separate from expenses, anonymous gifts and voids',()=>{
  const d=sample()
  const b=calc(d).books
  assert.deepEqual([b.duesLeft,b.feesLeft,b.closing,b.anonymous,b.statements[0].total],[90000,155000,580000,[3],130000])
  d.entries[0].void=true
  d.entries[1].date='2026-01-20'
  d.entries[4].amount+=5000
  d.entries[10].date='2026-11-30'
  const changed=calc(d).books,rows=moneyByMonth(d)
  assert.equal(changed.memberships[0].balance,-5000)
  assert.equal(changed.duesLeft,b.duesLeft)
  assert.equal(changed.statements[0].total,30000)
  assert.equal(rows.at(-1).closing,changed.closing)
  assert.deepEqual(rows.map(x=>x.closing),[300000,248000,485000])
})
test('calendar file exposes generic event kinds and correct Korean times only',()=>{
  const slots=calc(sample()).services.schedule
  const bytes=calendarFile(slots,new Date('2026-12-20T00:00:00Z'),'deadbeef')
  assert.match(bytes,/DTSTART:20261223T010000Z\r\nSUMMARY:Memorial service/)
  assert.doesNotMatch(bytes,/[가-힣]|P000|ATTENDEE|ORGANIZER|URL:/)
  assert.equal((bytes.match(/CLASS:PRIVATE/g)||[]).length,slots.length)
  assert.ok(bytes.endsWith('END:VCALENDAR\r\n'))
  assert.throws(()=>calendarFile([]))
})
test('cashbook to bank comparison retains only active gifts and binds the source bytes',t=>{
  const base=tmpdir(),dir=mkdtempSync(join(base,'bell-office-'))
  t.after(()=>{if(dirname(dir)===base)rmSync(dir,{recursive:true,force:true})})
  writeFileSync(join(dir,'bank.csv'),readFileSync(join(import.meta.dirname,'bank.csv')))
  const d=sample()
  const compare=()=>{
    writeFileSync(join(dir,'office.json'),JSON.stringify(d))
    return scan(dir,'office')
  }
  const a=compare()
  assert.equal(a.summary.ledger.rows,4)
  assert.equal(a.summary.ledger.withoutReference,1)
  assert.equal(reconcile(a.input).matches.length,1)
  assert.doesNotMatch(JSON.stringify(a),/[가-힣]|TX-|SAMPLE-/)
  d.people[0].name='Different'
  const b=compare()
  assert.notEqual(a.summary.fingerprint,b.summary.fingerprint)
  assert.deepEqual(a.input,b.input)
  d.entries[0].void=true
  assert.equal(compare().summary.ledger.rows,3)
  assert.deepEqual(giftRows(d).map(x=>x.entry),['T0002','T0003','T0004'])
  assert.doesNotMatch(giftCsv(d),/Different|SAMPLE-|TX-100101/)
})
test('operator HTML keeps script terminators inert and has a hash-bound script policy',()=>{
  const d=sample()
  d.people[0].name='</script><b>private</b>'
  const html=render(d)
  assert.equal((html.match(/<\/script>/gi)||[]).length,1)
  assert.doesNotMatch(html,/<b>private|script-src 'unsafe-inline'/)
  assert.match(html,/default-src 'none'.*script-src 'sha256-/)
})

test('Korean template imports all six tables atomically, validates each cell and never overwrites',()=>{
  const empty=blank('2026-12-23'),src=template()
  const {next,count,added}=appendSheets(empty,src)
  assert.equal(count,35)
  assert.deepEqual(added,[9,3,8,1,12,2])
  assert.deepEqual(next,{...sample(),opening:0})
  assert.deepEqual(empty,blank(empty.day))
  assert.throws(()=>appendSheets(next,src),e=>e.line===2&&e.field==='people')
  assert.deepEqual(appendSheets(empty,template(['registrations','people','events'])).next.registrations,sample().registrations)
  for(const text of [src.replace('연꽃 01','=A2'),src.replace('연꽃 01',' private'),src.replace('30000','30,000'),src.replace('신도번호','A'),src.replace('문자','AUTO'),template(['entries'])]){
    assert.throws(()=>appendSheets(empty,text),e=>e.line>0&&!e.message.includes('private'))
  }
})
test('volunteer list contains only a random label and eligible public numbers',()=>{
  const doc=sample(),pass=issueDoor(doc,'V0002')
  const html=doorPage(pass,volunteerTemplate())
  assert.equal((html.match(/data-place="/g)||[]).length,2)
  assert.match(html,/script-src 'sha256-/)
  assert.doesNotMatch(html.replace(pass.key,''),/P000|V000|T000|R000|H000|TX-|TEST-|SAMPLE-|동지|솔잎|연꽃|기도문|2026|[0-9]0000\b/)
  assert.ok(html.includes(pass.key))
  const raw=JSON.stringify({version:1,key:pass.key,places:[1]})
  assert.deepEqual(reviewDoor(pass,doc,raw),[{row:5,place:1}])
  assert.deepEqual(doc,sample())
  const other=issueDoor(doc,'V0002')
  assert.throws(()=>reviewDoor(other,doc,raw))
  assert.throws(()=>issueDoor(doc,'V0001'))
  for(const places of [[],[0],[3],[2,2],[2,1,3],['1'],[true],[-1]]){
    assert.throws(()=>reviewDoor(pass,doc,JSON.stringify({version:1,key:pass.key,places})))
  }
  for(const bad of [raw.replace('1,','1,"version":1,'),raw.replace(']','],"name":"unexpected"'),raw+' '.repeat(17000),'not-json']){
    assert.throws(()=>reviewDoor(pass,doc,bad))
  }
  assert.throws(()=>reviewDoor(pass,structuredClone(doc),raw))
  doc.registrations[5].attended=true
  assert.throws(()=>reviewDoor(pass,doc,raw))
  assert.deepEqual(issueDoor(doc,'V0002').links,[{row:6,place:2}])
  doc.day='2026-12-24'
  assert.deepEqual(issueDoor(doc,'V0001').links.map(x=>x.place),[2,1,3])
})

test('Korean calendar matches published dates and every day round-trips including leap months',()=>{
  const check=[
    ['2026-02-17','2026-01-01'],['2026-05-24','2026-04-08'],['2026-09-25','2026-08-15'],
    ['2027-02-07','2027-01-01'],['2027-02-21','2027-01-15'],['2027-06-09','2027-05-05'],
    ['2027-08-08','2027-07-07'],['2027-09-15','2027-08-15']
  ]
  for(const [solar,lunar] of check)assert.deepEqual(lunarLookup('lunar',lunar),{solar,lunar,leap:false})
  assert.equal(lunarLookup('leap','2025-06-01').solar,'2025-07-25')
  let days=0,extra=0
  for(let n=Date.parse('2000-01-01');n<=Date.parse('2050-12-31');n+=86400000){
    const solar=new Date(n).toISOString().slice(0,10)
    const date=lunarLookup('solar',solar)
    assert.equal(date.solar,solar)
    assert.deepEqual(lunarLookup(date.leap?'leap':'lunar',date.lunar),date)
    days++;extra+=Number(date.leap)
  }
  assert.equal(days,18628)
  assert.equal(extra,555)
})
test('calendar rejects ambiguous or invalid dates, annual memorial proposals never silently adjust',()=>{
  for(const [type,date] of [['solar','2026-02-29'],['solar','1999-12-31'],['solar','2051-01-01'],
    ['solar','2026-02-31'],['leap','2026-04-08'],['lunar','2050-11-19'],['lunar','2025-01-00'],
    ['lunar','2025-02-30'],['lunar','2026-4-8'],['lunar',null],['solar',['2026-01-01']],['other','2026-01-01']]){
    assert.equal(lunarLookup(type,date),null)
  }
  assert.equal(nextAnniversary('2025-07-25','2026-01-01'),null)
  assert.equal(nextAnniversary('2024-04-08','2025-01-29'),null)
  assert.equal(nextAnniversary('2026-12-17','2026-12-23').solar,'2027-12-06')
  assert.equal(nextAnniversary('2026-12-17','2027-12-06').solar,'2027-12-06')
  assert.notEqual(nextAnniversary('2026-12-17','2027-12-07').solar,'2027-12-06')
})
test('encrypted backup round-trip, unique files, Korean passphrases, wrong key and damaged files',async()=>{
  const d=sample()
  const secret=crypto.randomUUID()+' 모의 백업'
  const a=await sealBackup(d,secret),b=await sealBackup(d,secret)
  assert.notDeepEqual(a,b)
  assert.deepEqual(await openBackup(a,secret),d)
  for(const text of [secret,'TX-100101','연꽃 01','가족 건강'])assert.ok(!Buffer.from(a).includes(text))
  await assert.rejects(openBackup(a,secret+'x'))
  for(const offset of [0,25,54,90,a.length-1]){
    const damaged=a.slice();damaged[offset]^=1
    await assert.rejects(openBackup(damaged,secret))
  }
  await assert.rejects(openBackup(a.slice(0,-1),secret))
  await assert.rejects(openBackup(new Uint8Array(maxBackup+1),secret))
  await assert.rejects(sealBackup(d,'too short'))
  assert.deepEqual(d,sample())
})
