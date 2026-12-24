const $=x=>document.getElementById(x)
let doc=structuredClone(original.doc), packet=original.packet, ko=false, screen='home', filter='', query='', undo=[], dirty=false
const t=(a,b)=>ko?b:a
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c])
const won=n=>(n<0?'−':'')+'₩'+Math.abs(n).toLocaleString('en-US')
const paths={
 home:'M3 10 12 3l9 7v11h-6v-7H9v7H3z',people:'M15 21v-2a6 5 0 0 0-12 0v2M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M17 4q6 3 0 7m1 4q4 1 4 6',
 events:'M7 3h10m-5 0v-2M7 5c-6 2-6 10 0 12h10c6-2 6-10 0-12ZM9 5Q5 11 9 17m6-12q4 6 0 12M7 19h10m-5 0v4',
 memorials:'M12 3Q4 12 12 18Q20 12 12 3ZM8 11L2 8Q2 20 12 20T22 8L16 11M6 21h12',
 agenda:'M3 5h18v16H3zM7 3v5m10-5v5M3 11h18M7 15h2m4 0h2M7 18h2',
 entries:'M3 5Q7 2 12 5Q17 2 21 5V21Q17 18 12 21Q7 18 3 21ZM12 5v16',
 balances:'M2 6h20v14H2zM2 11h20M6 16h4',outreach:'M3 5h18v14H3zM3 6l9 7 9-7',
 security:'M12 2 3 6v6q1 7 9 10 8-3 9-10V6ZM8 12l3 3 5-6',plus:'M4 12h16M12 4v16',
 right:'M4 12h16M14 6l6 6-6 6',file:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',check:'M4 12l5 5L20 6',
 print:'M6 9V3h12v6M6 17H2V9h20v8h-4M6 14h12v7H6z',x:'M5 5l14 14M19 5 5 19',menu:'M3 6h18M3 12h18M3 18h18',
 bell:'M4 18q2-2 2-6V9a6 6 0 0 1 12 0v3q0 4 2 6ZM10 21h4M12 1v2',money:'M2 6h20v13H2zM15 12.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0M5 10v5m14 0v-5'
}
const icon=k=>`<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[k]}"/></svg>`
const words={
 home:['Morning desk','오늘의 업무'],people:['Households','신도 · 가족'],events:['Events & lanterns','행사 · 연등'],memorials:['Memorials','영가 · 재일'],agenda:['Calendar','일정 관리'],
 entries:['Cashbook','수입 · 지출'],balances:['Dues & fees','회비 · 동참금'],outreach:['Mail & notices','우편 · 문자'],security:['Access report','접근 검증'],
 welcome:['Welcome','신도'],services:['Services','의식'],books:['Books','회계'],directory:['Directory','신도 원장'],ledger:['Ledger','장부'],outbox:['Outbox','발송함'],
 registrations:['Enrollment','동참 접수'],appointments:['Appointment','일정'],name:['Name or alias','이름 또는 별칭'],family:['Household ID','세대 번호'],group:['Circle','모듬'],status:['Status','상태'],birthday:['Birthday observance','생일 예정일'],due:['Monthly dues','월회비'],channel:['Permission','수신 동의'],until:['Valid through','동의 만료일'],contact:['Test destination','모의 연락처'],
 title:['Title','제목'],kind:['Type','구분'],date:['Date','날짜'],time:['Time','시간'],end:['Ends','종료일'],capacity:['Capacity','정원'],fee:['Fee','동참금'],person:['Member','신도'],event:['Event','행사'],seat:['Lantern no.','등번호'],prayer:['Prayer','축원'],relation:['Relationship','관계'],
 registration:['Registration','접수 번호'],period:['Dues month','납부 월'],amount:['Amount (₩)','금액 (원)'],fund:['Fund','계정'],reference:['Payment reference','거래번호'],day:['Office date','업무 기준일'],opening:['Opening balance','이월금'],settings:['Office settings','업무일 설정'],
 active:['Active','활동'],paused:['Paused','중지'],guest:['Guest','비신도'],lotus:['Lotus','연꽃'],pine:['Pine','솔잎'],youth:['Youth','청년'],sms:['SMS','문자'],letter:['Letter','우편'],none:['None','미동의'],
 gift:['Donation','시주'],dues:['Dues','회비'],income:['Other income','기타 수입'],expense:['Expense','지출'],general:['General','일반'],building:['Building','불사'],meals:['Meals','공양'],relief:['Relief','구호'],
 lantern:['Lantern','연등'],retreat:['Retreat','수련회'],service:['Service','법회'],cancelled:['Cancelled','취소'],wait:['Waitlist','대기'],collision:['Number conflict','등번호 중복'],missingPrayer:['Prayer missing','축원 미입력'],ended:['Ended','종료'],inactive:['Inactive','비활동'],noPermission:['No consent','미동의'],expired:['Expired','동의 만료'],noContact:['No destination','주소 없음'],repeat:['Same destination','연락처 중복'],household:['Same household','동일 세대'],
 paid:['Settled','완납'],partial:['Partial','일부 납부'],unpaid:['Unpaid','미납'],over:['Overpaid','초과 납부'],ready:['Ready','준비 완료'],void:['Voided','취소 처리'],appointment:['Appointment','일정'],memorial:['Memorial','재일'],all:['All','전체'],labels:['Labels','우편 라벨'],statement:['Gift statement','시주 내역서']
}
const w=k=>words[k]?t(...words[k]):k
const btn=(a,label,cls='',i='')=>`<button type="button" aria-label="${esc(label)}" data-a="${esc(a)}" class="${cls}">${i?icon(i):''}${esc(label)}</button>`
const tag=(value,c='')=>`<span class="tag ${c}">${esc(value)}</span>`
const cash=x=>`<span class="cash">${won(x)}</span>`
const next=(a,label)=>btn(a,label,'line','right')
const at=(type,id)=>doc[type].find(x=>x.id===id)
const who=id=>at('people',id)?.name??t('Anonymous','무기명')
const titleFor=id=>at('events',id)?.title
const find=(...items)=>items.join(' ').toLowerCase().includes(query.trim().toLowerCase())
const dt=v=>new Intl.DateTimeFormat(ko?'ko-KR':'en-US',{month:'short',day:'numeric',weekday:'short',timeZone:'UTC'}).format(new Date(v+'T00:00:00Z'))
const label=(text,hint='')=>`<b>${esc(text)}</b>${hint?`<small>${esc(hint)}</small>`:''}`
const dataTable=(headers,rows)=>`<div class="scroll"><table><thead><tr>${headers.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(v=>`<td>${v}</td>`).join('')}</tr>`).join('')||`<tr><td class="empty" colspan="${headers.length}">${t('No records in this view.','해당 내역이 없습니다.')}</td></tr>`}</tbody></table></div>`
const panel=(title,body,act='')=>`<section><header><h2>${esc(title)}</h2>${act}</header>${body}</section>`
const stats=items=>`<div class="stats">${items.map(([a,b,c,d])=>`<button data-a="${a}"><i>${icon(d||a)}</i><span>${esc(b)}</span><strong>${esc(c)}</strong></button>`).join('')}</div>`
const card=(k,title,sub,action,sty='')=>`<button class="card ${sty}" data-a="${action}"><i>${icon(k)}</i><span>${label(title,sub)}</span>${icon('right')}</button>`
const bar=(choices,action='')=>`<div class="bar"><input id="query" value="${esc(query)}" placeholder="${t('Search this view','목록 검색')}" aria-label="${t('Search','검색')}">${choices?`<select id="filter" aria-label="${t('Filter','필터')}">${Object.entries(choices).map(([k,v])=>`<option value="${esc(k)}" ${k===filter?'selected':''}>${esc(v)}</option>`).join('')}</select>`:''}${action}</div>`
const opts=keys=>Object.fromEntries(keys.map(k=>[k,w(k)]))
const clean=arr=>arr.filter(Boolean).join('')
let model,wel,svc,book,reach
function calculate(){
  model=project(doc)
  const reports=desks.map((key,i)=>packet?packet.proof.jobs[i].worker.report:perform(key,model[key]))
  ;[wel,svc,book,reach]=reports
}
const add=(type,name)=>btn('new:'+type,name,'solid','plus')
const edit=(type,id)=>btn('edit:'+type+':'+id,t('Edit','수정'),'plain')
const print=(key,name)=>btn('paper:'+key,name||t('Print','인쇄'),'line','print')
const summary=()=>packet?(packet.mode==='recorded'?t('Recorded OpenShell','OpenShell 기록'):t('Verified OpenShell','OpenShell 검증')):t('Local draft · unverified','로컬 초안 · 미검증')
function shell(){
  document.documentElement.lang=ko?'ko':'en'
  const nav=keys=>keys.map(k=>btn(k,w(k),screen===k?'current':'',k)).join('')
  $('shell').innerHTML=`<aside><div class="brand"><svg viewBox="0 0 42 45"><path d="M21 2Q1 32 21 37Q41 32 21 2ZM13 21Q7 14 2 14Q3 36 21 40Q39 36 40 14Q35 14 29 21M12 43H30"/></svg>Bellkeeper</div>
    <div class="kicker">${t('Temple office','종무소')}</div><nav>${nav(['home','people','events','memorials','agenda'])}<hr>${nav(['entries','balances','outreach'])}<hr>${nav(['security'])}</nav>
    <footer>${btn('storage',t('Files & handoff','파일 · 인계'),'','file')}<small>OPENCLAW &nbsp; / &nbsp; NVIDIA OPENSHELL</small></footer></aside>
    <main><div class="top"><button class="menu" data-a="menu" aria-label="Menu">${icon('menu')}</button>
    ${btn('settings',doc.day,'plain','agenda')}${tag(t('Synthetic','모의 자료'),'muted')}<span class="space"></span>
    ${btn('security',summary(),'status '+(!packet?'draft':''),'security')}${btn('lang',ko?'English':'한국어','line')}${btn('storage',t('Files','파일'),'line','file')}</div>
    <div class="inside">${dirty?`<div class="notice">${t('Edited locally. Save a snapshot before closing.','로컬 수정본입니다. 닫기 전에 저장하세요.')}${btn('undo',t('Undo','실행 취소'),'plain')}${btn('save',t('Plain JSON','일반 JSON 저장'),'line')}${btn('protect',t('Encrypted backup','암호화 저장'),'line')}</div>`:''}
    <div id="view"></div></div></main>`
  draw()
}
function draw(){
  $('view').innerHTML=({home,people,events,memorials,agenda,entries,balances,outreach:mailing,security})[screen]()
}
function go(key,f=''){
  query='';filter=f;screen=key;closeDialog();shell();window.scrollTo(0,0)
}
const heading=(title,subtitle='',actions='')=>`<div class="heading"><div><h1>${esc(title)}</h1>${subtitle?`<p>${esc(subtitle)}</p>`:''}</div><div class="actions">${actions}</div></div>`
function eventTitle(x){
  if(x.type==='memorial')return doc.memorials[x.index].name+' · '+(ko?x.rite+'일재':'Day '+x.rite)
  return doc[x.type==='event'?'events':'appointments'][x.index].title
}
function agendaRow(x){
  const type=x.type==='event'?'events':x.type==='memorial'?'memorials':'appointments'
  const row=doc[type][x.index]
  const clash=svc.conflicts.some(c=>c.includes(svc.schedule.indexOf(x)))
  return `<button class="slot" data-a="${type==='appointments'?'edit:appointments:'+row.id:'detail:'+type+':'+row.id}"><time>${esc(x.time)}</time><span>${label(eventTitle(x),dt(x.date)+' · '+w(x.type))}</span>${clash?tag(t('Overlap','일정 겹침'),'warn'):icon('right')}</button>`
}
const empty=()=>`<p class="pad">${t('Nothing scheduled.','예정된 일정이 없습니다.')}</p>`
function home(){
  const holds=svc.assignments.filter(a=>a.reason).length
  const issues=svc.conflicts.length
  const dates=svc.schedule.filter(x=>x.date>=doc.day)
  return `<div class="hero"><div class="kicker">${t('Office briefing','종무소 업무 요약')} &nbsp; · &nbsp; ${esc(dt(doc.day))}</div>
    <h1>${t('The morning desk','오늘의 업무')}</h1>
    <p>${t(`${dates.filter(x=>x.date===doc.day).length} items today. ${issues?issues+' time '+(issues===1?'conflict':'conflicts')+' to check.':'No overlapping start times.'}`,`오늘 일정 ${dates.filter(x=>x.date===doc.day).length}건 · 겹치는 시간 ${issues}건`)}</p>
    ${add('people',t('New household','신도 등록'))}${add('registrations',t('Enroll','동참 접수'))}${add('entries',t('Record gift','시주 입력'))}</div>`+
    stats([['people',t('Households','세대'),wel.families.length],['events',t('Enrolled','접수 건수'),svc.rolls.reduce((n,r)=>n+r.members.length,0)],['balances',t('Open balances','미납 합계'),won(book.duesLeft+book.feesLeft)],['outreach',t('Notice drafts','안내 초안'),reach.candidates.length]])+
    `<div class="cols">${panel(t('Coming up','다가오는 일정'),dates.slice(0,5).map(agendaRow).join('')||empty(),next('agenda',w('agenda')))}
    ${panel(t('Needs a decision','확인할 업무'),card('events',t(`${holds} enrollment holds`,`접수 보류 ${holds}건`),t('Check prayers, capacity and numbers','축원 · 정원 · 등번호 확인'),'events')+
      card('outreach',t(`${reach.suppressed.length} notices held`,`안내 보류 ${reach.suppressed.length}건`),t('Check consent and shared destinations','동의 상태와 중복 수신처 확인'),'outreach')+
      card('balances',t('Review monthly dues','월회비 확인'),won(book.duesLeft)+' · '+doc.day.slice(0,7),'balances')+
      card('people',t('Upcoming birthdays','다가오는 생일'),t(`${wel.birthdays.length} in the next 30 days`,`30일 내 ${wel.birthdays.length}명`),'birthdays'))}</div>`+
    `<div class="proofbar">${icon('security')}<span>${label(summary(),packet?t('4 workers · 24 denied operations · no messages sent','작업 4개 · 접근 24건 차단 · 발송 없음'):t('No new sandbox has run.','새 샌드박스 실행 기록이 없습니다.'))}</span>${next('security',w('security'))}</div>`
}
const personLink=id=>id?btn('detail:people:'+id,who(id),'link'):esc(who(id))
const eventLink=id=>btn('detail:events:'+id,titleFor(id),'link')
const rowView=(headers,rows)=>`<section id="rows">${dataTable(headers,rows)}</section>`
function people(){
  const rows=doc.people.flatMap((p,i)=>{
    if(!find(p.id,p.name,p.family,w(p.group),p.birthday)||filter&&!(filter==='birthday'?wel.birthdays.includes(i):[p.group,p.status].includes(filter)))return []
    return [[personLink(p.id)+`<small>${p.id} · ${p.family}</small>`,esc(w(p.group)),tag(w(p.status),p.status==='active'?'':'muted'),esc(p.birthday||'—'),cash(book.memberships[i].balance),edit('people',p.id)]]
  })
  return heading(w('people'),t('Open a name to view family members, registrations and gifts.','이름을 눌러 가족, 동참 내역과 시주를 확인하세요.'),add('people',t('Register','신도 등록')))+
    bar({'':w('all'),birthday:t('Birthday within 30 days','30일 내 생일'),...opts([...circles,'active','paused'])},
      btn('birthdays',t('Birthdays','생일자'),'line')+print('list',t('Roster','명부')))+
    rowView([w('person'),w('group'),w('status'),w('birthday'),t('Dues left','미납 회비'),''],rows)
}
function events(){
  const rows=doc.events.flatMap((e,i)=>{
    if(!find(e.title,e.id,e.date)||filter&&!(filter==='expiring'?svc.expiring.includes(i):filter===e.kind))return []
    const r=svc.rolls[i]
    return [[eventLink(e.id)+`<small>${e.id} · ${w(e.kind)}</small>`,label(e.date,e.time+' → '+e.end),cash(e.fee),`${r.members.length} / ${e.capacity}`,tag(`${r.ready.length} ${t('ready','준비')}`),edit('events',e.id)]]
  })
  const held=svc.assignments.filter(x=>x.reason)
  return heading(w('events'),t('Requested numbers take priority. Unassigned lanterns are provisional.','지정 등번호를 우선 배정합니다. 자동 배정은 임시 번호입니다.'),add('events',t('New event','행사 등록'))+add('registrations',w('registrations')))+
    bar({'':w('all'),expiring:t('Ending within 14 days','14일 내 만료'),...opts(eventKinds)},btn('expiring',t('Ending soon','만료 예정'),'line'))+
    rowView([w('event'),w('date'),w('fee'),w('capacity'),w('status'),''],rows)+
    panel(t('Enrollment holds','접수 보류'),dataTable([w('person'),w('event'),w('status'),''],held.map(x=>{
      const r=doc.registrations[x.index]
      return [personLink(r.person),eventLink(r.event),tag(w(x.reason),'warn'),edit('registrations',r.id)]
    })))
}
function detail(type,id){
  const row=at(type,id)
  if(type==='people'){
    const ix=doc.people.indexOf(row)
    const members=doc.people.filter(p=>p.family===row.family)
    const list=doc.registrations.filter(r=>r.person===id)
    popup(row.name,`<p>${esc(id)} · ${row.family} · ${w(row.group)} · ${w(row.status)}</p>
    <div class="actions">${edit(type,id)}${btn('family:'+id,t('Add relative','가족 등록'),'line')}${btn('enroll:'+id,t('Enroll','동참 접수'),'line')}${btn('gift:'+id,t('New gift','시주 입력'),'line')}</div>
    <h3>${t('Household','세대')}</h3><div class="actions">${members.map(p=>personLink(p.id)).join('')}</div>
    <h3>${w('registrations')}</h3>${dataTable([w('event'),w('status'),''],list.map(r=>[eventLink(r.event),w(r.status),edit('registrations',r.id)]))}
    <h3>${t('Year to date','올해 누적')} · ${won(book.statements[ix].total)}</h3>
    <div class="actions">${print('person:'+id,w('statement'))}${btn('history:'+id,t('All payments','납부 내역'),'line')}</div>`)
  }else if(type==='events'){
    const list=doc.registrations.flatMap((r,j)=>{
      if(r.event!==id)return []
      const a=svc.assignments.find(x=>x.index===j)
      return [[personLink(r.person),esc(a?.number||'—'),cash(book.enrollments[j].due),tag(w(a?a.reason||'ready':'cancelled'),a?.reason?'warn':''),r.attended?btn('attend:'+r.id,t('Present ✓','참석 ✓'),'line'):row.date<=doc.day&&a&&!a.reason?btn('attend:'+r.id,t('Check in','출석'),'line'):'—',edit('registrations',r.id)]]
    })
    popup(row.title,`<p>${row.date} · ${row.time} · ${won(row.fee)}</p><div class="actions">${edit(type,id)}${btn('register:'+id,w('registrations'),'solid','plus')}${print('cards:'+id,t('Prayer cards','축원 · 등표'))}${print('roll:'+id,t('Attendance','참석 명부'))}${row.date<=doc.day&&doc.day<=row.end?btn('volunteer:'+id,t('Volunteer check-in','봉사자 출석'),'solid'):''}</div>
      <p>${t('Waiting and held registrations need a decision before printing. Review numbers again after edits.','대기·보류 건은 출력 전 확인하세요. 수정 후 등번호를 다시 확인하세요.')}</p>`+
      dataTable([w('person'),w('seat'),w('fee'),w('status'),t('Attendance','출석'),''],list))
  }else{
    const ix=doc.memorials.indexOf(row)
    popup(row.name,`<p>${esc(row.relation)} · ${esc(who(row.person))} · ${row.date}</p><div class="actions">${edit(type,id)}${print('memorial:'+id,t('Schedule & tablet','일정표 · 위패'))}</div>${annual(row)}`+
      dataTable([t('Day','일차'),w('date'),w('time')],svc.schedule.filter(x=>x.type==='memorial'&&x.index===ix).map(x=>[x.rite,x.date,x.time])))
  }
}
function memorials(){
  return heading(w('memorials'),t('Day one is the recorded date of death. Confirm the observance with the family.','별세일을 첫날로 계산합니다. 재일은 가족과 확인하세요.'),add('memorials',t('Register memorial','영가 등록')))+bar(null)+
    rowView([w('name'),w('person'),t('Date of death','별세일'),t('49th day','49재'),t('100th day','100재'),''],doc.memorials.filter(x=>find(x.name,x.id,who(x.person))).map(x=>[btn('detail:memorials:'+x.id,x.name,'link')+`<small>${esc(x.relation)}</small>`,personLink(x.person),x.date,plus(x.date,48),plus(x.date,99),edit('memorials',x.id)]))
}
const moonName=x=>x.leap?t('Leap month','윤달'):t('Lunar','음력')
const moonField=type=>type==='people'?'birthday':['appointments','memorials','events'].includes(type)?'date':''
function moonText(x){
  return x?`${t('Gregorian','양력')} ${x.solar}  ·  ${moonName(x)} ${x.lunar}`:t('No such date in the selected calendar or outside 2000–2050. Check the leap month.','해당 날짜가 없거나 2000–2050년 범위를 벗어났습니다. 윤달을 확인하세요.')
}
function moonPicker(start,field){
  const value=lunarLookup('solar',start)||lunarLookup('solar',doc.day)
  return `<div class="moon"><div class="moonControls">
    <label>${t('Input calendar','입력 기준')}<select id="basis">
      <option value="solar">${t('Gregorian','양력')}</option><option value="lunar">${t('Korean lunar','음력 평달')}</option>
      <option value="leap">${t('Korean lunar · leap month','음력 윤달')}</option></select></label>
    <label>${t('Date','날짜')}<input type="text" autocomplete="off" placeholder="YYYY-MM-DD" value="${value?.solar||''}" id="moonDate" maxlength="10"></label>
    </div>
    <output id="moonReadout" aria-live="polite">${esc(moonText(value))}</output>
    <div id="moonAction" ${value?'':'hidden'}>${btn('moonApply',field?t('Use for ','적용 · ')+w(field):t('Draft appointment','일정 초안 만들기'),'line','agenda')}</div>
    <p>${t('Local conversion for Gregorian 2000–2050. Confirm the observance with the family. Only the selected Gregorian date is saved.','양력 2000~2050년 범위를 오프라인에서 변환합니다. 재일은 가족과 확인하세요. 선택한 양력 날짜만 저장합니다.')}</p></div>`
}
function refreshMoon(){
  const x=lunarLookup($('basis').value,$('moonDate').value)
  $('moonReadout').textContent=moonText(x)
  $('moonAction').hidden=!x
  return x
}
function applyMoon(){
  const x=refreshMoon()
  if(!x)return
  const form=$('editor')
  if(!form)return editor('appointments','',{date:x.solar})
  const element=form.elements.namedItem(moonField(editing.type))
  const end=form.elements.namedItem('end')
  if(end&&end.value===element.value)end.value=x.solar
  element.value=x.solar
  $('moonDate').closest('details').open=false
  element.focus()
}
function annual(row){
  const projected=nextAnniversary(row.date,doc.day)
  const previous=lunarLookup('solar',row.date)
  return `<div class="annual"><b>${t('Next lunar anniversary','다음 음력 기일')}</b>
    <p>${projected?esc(moonText(projected)):t('Confirm a date manually. The source is outside range, a leap month or has no matching day.','날짜를 직접 확인하세요. 범위를 벗어났거나 윤달 또는 해당 일자가 없는 경우입니다.')}</p>
    ${projected?btn('anniversary:'+row.id,t('Draft appointment','일정 초안 만들기'),'line','agenda'):''}
    ${previous?`<small>${t('Original','별세일')} · ${moonText(previous)}</small>`:''}</div>`
}
function datesForView(){
  return svc.schedule.filter((x,i)=>find(x.date,eventTitle(x))&&(
    filter==='conflicts'?svc.conflicts.some(a=>a.includes(i)):filter==='past'?x.date<doc.day:
    x.date>=doc.day&&(!filter||filter==='week'&&x.date<=plus(doc.day,6)||filter==='today'&&x.date===doc.day||filter==='month'&&x.date.slice(0,7)===doc.day.slice(0,7))))
}
function agenda(){
  return heading(w('agenda'),t('Services, observances and office appointments in one place.','행사, 재일과 종무 일정을 함께 확인하세요.'),btn('moon',t('Lunar calendar','음양력 변환'),'line','agenda')+add('appointments',t('New appointment','일정 추가')))+
    bar({'':t('Upcoming','예정'),today:t('Today','오늘'),week:t('Next seven days','7일간'),month:t('Rest of month','이달 남은 일정'),conflicts:t('Overlaps','중복 시간'),past:t('Earlier','지난 일정')},print('agenda')+btn('calendar',t('Private ICS','일정 저장'),'line','file'))+
    `<section>${datesForView().map(agendaRow).join('')||empty()}</section>`
}
const payState=b=>b.balance<0?'over':b.balance===0?'paid':b.paid?'partial':'unpaid'
function balanceRows(){
  const rows=[]
  for(const [kind,accounts] of [['dues',book.memberships],['event',book.enrollments]]){
    accounts.forEach((b,i)=>{
      if(!b.due&&!b.paid)return
      const reg=kind==='event'?doc.registrations[i]:null
      const id=reg?reg.person:doc.people[i].id
      const title=reg?titleFor(reg.event)+(reg.status==='cancelled'?' · '+w('cancelled'):''):doc.day.slice(0,7)+' · '+w('dues')
      const state=payState(b)
      if(filter&&![kind,state].includes(filter)||!find(who(id),id,title,reg?.id))return
      rows.push({id,title,b,state,reg:reg?.id||''})
    })
  }
  return rows
}
function balances(){
  return heading(w('balances'),t('Monthly obligations and event commitments. Overpayments stay separate.','이달 회비와 동참금입니다. 초과 납부액은 별도로 확인하세요.'),print('balances'))+
    stats([['balances',w('dues'),won(book.duesLeft)],['events',w('event'),won(book.feesLeft)],['entries',t('Cash on hand','잔액'),won(book.closing)]])+
    bar({'':w('all'),...opts(['dues','event','paid','partial','unpaid','over'])},btn('csv',t('Balance CSV','미납 CSV'),'line','file'))+
    rowView([w('person'),t('Expected','약정'),t('Paid','납부'),t('Balance','차액'),w('status'),''],balanceRows().map(({id,title,b,state,reg})=>[
      personLink(id)+`<small>${esc(title)}</small>`,cash(b.due),cash(b.paid),cash(b.balance),tag(w(state),state==='paid'?'':'warn'),b.balance>0?btn('pay:'+id+':'+reg,t('Receive','수납'),'line'):btn('history:'+id,t('History','내역'),'plain')
    ]))
}
function ledgerRows(){
  return doc.entries.filter(x=>(!filter||[x.kind,x.fund,x.void?'void':''].includes(filter))&&find(x.id,x.date,who(x.person),x.reference,x.person,w(x.kind),x.amount)).slice().sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id))
}
function entryTable(rows){
  return dataTable([w('date'),w('kind'),w('person'),w('amount'),''],rows.map(x=>[
    label(x.date,x.id),label(w(x.kind),w(x.fund)+(x.period?' · '+x.period:'')),x.person?personLink(x.person):x.kind==='gift'?esc(who('')):'—',
    x.void?tag(w('void'),'muted'):cash(x.kind==='expense'?-x.amount:x.amount),btn('entry:'+x.id,t('Details','상세'),'line')]))
}
function entries(){
  return heading(w('entries'),t('Balances include active entries only. A void keeps the original row.','유효 내역만 합산합니다. 취소한 행도 남습니다.'),add('entries',t('New entry','입출금 등록'))+btn('funds',t('By fund','계정별'),'line')+print('month',t('Month close','월말 결산')))+
    stats([['entries',t('Month in','월 수입'),won(book.monthIn),'money'],['entries',t('Month out','월 지출'),won(book.monthOut),'money'],['entries',t('Closing balance','잔액'),won(book.closing),'entries']])+
    bar({'':w('all'),...opts([...categories,...funds,'void'])},btn('csv',t('Export CSV','CSV 저장'),'line','file')+print('entries'))+
    `<section id="rows">${entryTable(ledgerRows())}</section>`
}
function eligible(){
  return reach.candidates.filter(({index,channel})=>{
    const p=doc.people[index]
    return (!filter||[channel,p.group].includes(filter))&&find(p.name,p.id,w(p.group))
  })
}
function mailing(){
  return heading(w('outreach'),t('One general notice per destination and one postal letter per household. No sending.','수신처별 안내 1건, 세대별 우편 1건으로 제한합니다. 발송 기능은 없습니다.'),print('labels',w('labels')))+
    bar({'':w('all'),...opts(['letter','sms',...circles])},print('letters',t('Letter drafts','편지 초안')))+
    rowView([w('person'),w('channel'),w('until'),''],eligible().map(({index,channel})=>{
      const p=doc.people[index];return [personLink(p.id),tag(w(channel)),p.until,btn('notice:'+p.id,t('Preview','미리보기'),'line')]
    }))+
    panel(t('Withheld from this mailing','발송 제외'),dataTable([w('person'),t('Reason','사유'),''],reach.suppressed.map(x=>{
      const p=doc.people[x.index];return [personLink(p.id),tag(w(x.reason),'warn'),edit('people',p.id)]
    })))
}
function security(){
  const proof=packet?.proof
  const keys=[...desks,'directory','ledger','outbox']
  const cell=(x,i,k)=>{
    const allowed=x.read||x.written
    return `<button data-a="probe:${i}:${k}" class="probe ${allowed?'ok':'no'}">${allowed?(x.read?t('Read','읽기'):t('+1 byte','1바이트')):'EACCES'}</button>`
  }
  const matrix=proof?dataTable([t('Worker','작업'),...keys.map(w)],[
    [label(t('Control','대조군'),'UID '+proof.control.uid),...keys.map(k=>cell(proof.control.targets[k],'control',k))],
    ...proof.jobs.map(({worker},i)=>[label(w(worker.role),'UID '+worker.uid),...keys.map(k=>cell(worker.probes[k],i,k))])
  ]):''
  const intro=packet?`<div class="seal">${icon('security')}<span>${label(t('4 tasks completed · 24 operations blocked','작업 4개 완료 · 접근 24건 차단'),summary()+' · '+packet.id+' · '+packet.phase)}</span>${btn('proof',t('Full evidence','상세 증거'),'line','file')}</div>`:
    `<div class="notice">${t('New draft. Save it and run OpenClaw to check it under OpenShell.','새 초안입니다. 저장 후 OpenClaw로 실행해 검증하세요.')}${btn('storage',t('Run guide','실행 방법'),'line')}</div>`
  return heading(w('security'),t('Each policy grants access to one work order, one output folder and the runtime paths.','각 정책은 작업 입력 하나, 결과 폴더 하나와 실행에 필요한 경로의 접근을 허용합니다.'))+intro+workDelta()+
    (proof?panel(t('Choose a cell to inspect the attempt','각 칸을 눌러 접근 기록을 확인하세요'),matrix+`<p class="pad">${t('The control appended a byte to two disposable copies. The launcher restored both in place. OpenShell then denied every worker those writes.','대조군은 시험용 사본 두 개에 각각 1바이트를 기록했습니다. 원상 복구 후 OpenShell이 모든 작업의 쓰기를 차단했습니다.')}</p>`):'')+
    panel(t('What reaches each worker?','작업에 전달되는 정보'),`<div class="cards">${desks.map((x,i)=>card(['people','events','entries','outreach'][i],w(x),
      [t('Household groups and dates','세대, 모듬, 날짜'),t('Dates, numbers and capacity','날짜, 번호, 정원'),t('Amounts and payment periods','금액과 납부 기간'),t('Permission and recipient groups','수신 동의와 수신처 그룹')][i],'input:'+x)).join('')}</div>`)+
    panel(t('Change the private fields','비공개 항목 바꾸기'),`<div class="pad"><p>${t('Compare two sets of work orders locally. The second uses different names, prayer text and payment references.','이름, 축원문, 거래번호를 바꾼 입력을 만들어 두 세트를 로컬에서 비교합니다.')}</p>${btn('twins',t('Compare work orders','작업 입력 비교'),'solid')}</div>`)+
    `<p>${t('The page is offline. Evidence is a snapshot, checked on the host. No new sandbox runs here. The operator, launcher and host are trusted.','오프라인 화면입니다. 증거는 호스트에서 확인한 기록입니다. 새 샌드박스는 실행되지 않습니다. 담당자와 실행기 및 호스트를 신뢰하는 구성입니다.')}</p>`
}
function twins(){
  const other=structuredClone(doc)
  for(const p of other.people)p.name='Alias '+p.id
  for(const m of other.memorials)m.name='Memorial '+m.id
  for(const a of [...other.events,...other.appointments])a.title='Title '+a.id
  for(const r of other.registrations)if(r.prayer)r.prayer='Changed request '+r.id
  for(const e of other.entries)e.reference='OTHER-'+e.id
  const twin=project(other)
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
  const cells=desks.map(x=>[w(x),tag(same(model[x],twin[x])?t('Identical','동일'):t('Changed','변경')),tag(same(perform(x,model[x]),perform(x,twin[x]))?t('Identical','동일'):t('Changed','변경'))])
  popup(t('Two offices, one comparison','두 사무실 비교'),`<p>${t('Replaced private text in a copy. Kept dates, amounts and whether each prayer exists. This comparison uses local calculations only.','사본의 비공개 문구를 바꾸고 날짜, 금액, 축원문 유무는 유지했습니다. 로컬 계산만 사용합니다.')}</p>`+dataTable([t('Desk','작업'),t('Input','입력'),t('Result','결과')],cells))
}
const mapFields={
  people:['name','family','group','status','birthday','due','channel','until','contact'],
  events:['title','kind','date','time','end','capacity','fee'],registrations:['person','event','seat','prayer','status'],
  memorials:['person','name','relation','date','time'],appointments:['title','date','time'],
  entries:['kind','person','registration','period','date','amount','fund','reference'],settings:['day','opening']
}
const choices=rows=>Object.fromEntries(rows)
const emptyChoice={'':t('Choose…','선택…')}
function field(type,k,val){
  const lists={
    person:{...emptyChoice,...choices(doc.people.map(p=>[p.id,p.id+' · '+p.name]))},
    event:{...emptyChoice,...choices(doc.events.map(e=>[e.id,e.id+' · '+e.title]))},
    registration:{...emptyChoice,...choices(doc.registrations.filter(r=>r.status==='active').map(r=>[r.id,r.id+' · '+titleFor(r.event)+' · '+who(r.person)]))},
    kind:opts(type==='events'?eventKinds:categories),group:opts(circles),status:opts(type==='people'?states:['active','cancelled']),channel:opts(channels),fund:opts(funds)
  }
  const format=['day','birthday','date','end','until'].includes(k)?'date':['due','fee','amount','seat','opening','capacity'].includes(k)?'number':k==='time'?'time':k==='period'?'month':'text'
  const required=['birthday','until','contact','prayer','person','event','registration'].includes(k)?'':'required'
  const input=lists[k]?`<select name="${k}">${Object.entries(lists[k]).map(([id,v])=>`<option value="${esc(id)}" ${id===val?'selected':''}>${esc(v)}</option>`).join('')}</select>`:
    `<input name="${k}" type="${format}" value="${esc(val)}" ${format==='number'?'min="0" step="1"':''} ${required} ${k==='family'?'pattern="H[0-9]{4}" placeholder="H0001"':''} maxlength="${k==='prayer'?180:k==='contact'?100:k==='reference'?40:50}">`
  return `<label>${esc(k==='date'&&type==='memorials'?t('Date of death','별세일'):w(k))}${input}</label>`
}
let editing=null
const freshId=type=>prefix[type]+String(1+Math.max(0,...doc[type].map(r=>Number(r.id.slice(1))))).padStart(4,'0')
function editor(type,id='',prefill={}){
  if(type==='registrations'&&(!doc.people.length||!doc.events.length))return popup(w(type),'<p>'+t('Register a member and event first.','신도와 행사를 먼저 등록하세요.')+'</p>')
  const base=type==='settings'?doc:id?at(type,id):{day:doc.day,date:doc.day,time:'10:00',end:doc.day,fee:0,capacity:20,seat:0,
    due:0,period:doc.day.slice(0,7),reference:'TEST-'+freshId('entries'),channel:'none',family:'H'+String(1+Math.max(0,...doc.people.map(p=>Number(p.family.slice(1))))).padStart(4,'0'),...prefill}
  editing={type,id}
  const note={
    people:t('Use a test alias. Enter the next observed birthday as a Gregorian date. Contact permission requires an end date and test destination.','모의 별칭만 사용하세요. 다음 생일을 양력 날짜로 입력하세요. 수신 동의 시 만료일과 모의 수신처가 필요합니다.'),
    registrations:t('Use zero for an automatic lantern number. Blank prayers stay on hold for lanterns and prayer services.','등번호 0은 자동 배정입니다. 연등과 기도의 축원문이 없으면 보류됩니다.'),
    entries:t('Use TX- plus six digits only for a verified bank reference. Internal codes stay unpaired. Gifts may be anonymous.','확인된 은행 거래번호만 TX- 뒤에 숫자 여섯 자리로 입력하세요. 내부 번호는 자동 연결되지 않습니다. 무기명 시주도 가능합니다.'),
    settings:t('Changing the date recalculates upcoming observances, monthly dues and contact consent.','기준일에 따라 재일, 월회비, 수신 동의를 다시 계산합니다.')
  }
  popup(w(type)+(id?' · '+id:''),`<form id="editor"><div class="fields">${mapFields[type].map(k=>field(type,k,base[k]??'')).join('')}</div>
    ${moonField(type)?`<details class="picker"><summary>${t('Korean lunar calendar','음양력 변환')}</summary>${moonPicker(base[moonField(type)]||doc.day,moonField(type))}</details>`:''}
    <p>${note[type]||t('Use synthetic records only.','모의 자료만 사용하세요.')}</p><div id="problem" role="alert"></div>
    <div class="actions">${btn('close',t('Cancel','닫기'),'line')}<button type="submit" class="solid">${t('Save local draft','로컬 초안 저장')}</button></div></form>`)
  toggleFields()
}
function toggleFields(){
  const f=$('editor')
  if(!f)return
  const val=k=>f.elements.namedItem(k)?.value
  const show=(k,yes)=>{
    const e=f.elements.namedItem(k)
    e.disabled=!yes
    e.parentElement.hidden=!yes
  }
  if(editing.type==='entries'){
    show('registration',val('kind')==='event')
    show('person',['gift','dues'].includes(val('kind')))
    show('period',val('kind')==='dues')
  }
  if(editing.type==='people'){
    show('due',val('status')==='active')
    show('until',val('channel')!=='none')
    show('contact',val('channel')!=='none')
  }
  if(editing.type==='registrations')show('seat',at('events',val('event'))?.kind==='lantern')
}
function commit(copy){
  validate(copy)
  resetDoors()
  undo.push({doc,packet,dirty})
  if(undo.length>16)undo.shift()
  doc=copy;packet=null;dirty=true
  calculate();go(screen)
}
function submit(f){
  const {type,id}=editing
  const copy=structuredClone(doc)
  const row={}
  for(const k of mapFields[type]){
    const el=f.elements.namedItem(k)
    row[k]=el.type==='number'?(el.disabled?0:el.valueAsNumber):el.disabled?'':el.value.trim()
  }
  if(type==='entries'){
    row.void=false
    if(row.kind==='event'){
      row.person=at('registrations',row.registration)?.person||''
      const index=doc.registrations.findIndex(r=>r.id===row.registration)
      if(svc.assignments.some(x=>x.index===index&&['wait','collision'].includes(x.reason))){
        $('problem').textContent=t('Resolve the waitlist or number conflict before recording payment.','대기 또는 등번호 중복을 해결한 후 수납하세요.')
        return
      }
    }
  }
  if(type==='registrations'&&id&&(at(type,id).attended||doc.entries.some(x=>x.registration===id))){
    const prev=at(type,id)
    if(prev.person!==row.person||prev.event!==row.event){
      $('problem').textContent=t('A registration with check-in or payment history cannot change member or event.','출석 또는 납부 내역이 있는 접수의 신도 또는 행사를 바꿀 수 없습니다.')
      return
    }
  }
  if(type==='settings')Object.assign(copy,row)
  else if(id)Object.assign(copy[type].find(r=>r.id===id),row)
  else copy[type].push({id:freshId(type),...row})
  try{
    commit(copy)
    message(t('Local draft updated','로컬 초안 수정 완료'))
  }catch(e){
    const advice={
      attendance:t('Undo the check-in before changing this attendance record.','먼저 해당 출석을 해제하세요.'),
      reference:t('Use a new reference of 3–40 letters, numbers, dots, _ or -.','3~40자의 새 영문·숫자 거래번호를 입력하세요.'),
      person:t('Check the alias and household ID, e.g. H0001.','이름과 세대 번호를 확인하세요. 예: H0001'),
      duplicate:t('Already enrolled. Edit the existing registration.','이미 접수되었습니다. 기존 접수 내역을 수정하세요.'),
      seat:t('Check existing numbers and event capacity.','등번호와 정원을 확인하세요.'),
      entry:t('Check amount, fund and date. Future payments are excluded.','금액, 계정과 날짜를 확인하세요. 미래 납부일은 입력할 수 없습니다.'),
      registration:t('Select an event and member. A paid enrollment cannot change owners.','행사와 신도를 선택하세요. 납부 내역이 있는 접수의 명의는 바꿀 수 없습니다.')
    }
    $('problem').textContent=advice[e.message]||t('Check the required values, date range and linked records.','필수 항목, 날짜 범위와 연결 내역을 확인하세요.')
  }
}
let timer
function message(s){$('toast').textContent=s;$('toast').hidden=false;clearTimeout(timer);timer=setTimeout(()=>$('toast').hidden=true,3400)}
function popup(title,body){
  $('pop').innerHTML=`<header><h2>${esc(title)}</h2><button type="button" data-a="close" aria-label="${t('Close','닫기')}">${icon('x')}</button></header><div class="body">${body}</div>`
  $('pop').setAttribute('aria-label',title)
  if(!$('pop').open)$('pop').showModal()
  $('pop').scrollTop=0
}
function closeDialog(){if($('pop').open)$('pop').close()}
function download(file,bytes,type='application/json'){
  const a=document.createElement('a')
  a.download=file
  a.href=URL.createObjectURL(new Blob([bytes],{type}))
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),15000)
}
function exportCsv(){
  const rows=screen==='balances'?
    [['member','registration','due_KRW','paid_KRW','balance_KRW','status'],...balanceRows().map(({id,reg,b,state})=>[id,reg,b.due,b.paid,b.balance,state])]:
    [['entry','date','type','fund','member','registration','period','amount_KRW','void'],...ledgerRows().map(x=>[x.id,x.date,x.kind,x.fund,x.person,x.registration,x.period,x.amount,x.void])]
  download(screen+'.csv','\uFEFF'+rows.map(line=>line.join(',')).join('\r\n')+'\r\n','text/csv;charset=utf-8')
}
const noticeBody=p=>t(`${p.name}, the office calendar is ready for ${doc.day}. Please contact the office to confirm a visit.`,`${p.name} 님, ${doc.day} 종무소 일정이 준비되었습니다. 방문 전 시간을 확인해 주세요.`)
const box=(title,sub,body)=>`<article><small>${esc(sub)}</small><h2>${esc(title)}</h2>${body}</article>`
const paperLine=(a,b)=>`<div class="paperline"><span>${esc(a)}</span><b>${esc(b)}</b></div>`
function preview(key,id){
  let body='',title='',num=1
  if(key==='list'){
    title=t('Member roster','신도 명부')
    const list=doc.people.filter((p,i)=>find(p.id,p.name,p.family,w(p.group),p.birthday)&&(!filter||(filter==='birthday'?wel.birthdays.includes(i):[p.group,p.status].includes(filter))))
    num=list.length
    body=dataTable(['ID',w('name'),w('family'),w('group'),w('status')],list.map(p=>[p.id,esc(p.name),p.family,w(p.group),w(p.status)]))
  }
  if(key==='agenda'){
    title=w('agenda')
    const list=datesForView();num=list.length
    body=dataTable([w('date'),w('time'),w('title')],list.map(x=>[x.date,x.time,esc(eventTitle(x))]))
  }
  if(key==='memorial'){
    title=t('Memorial schedule','재일 일정표')
    const row=at('memorials',id)
    body=box(row.name,row.relation,paperLine(w('person'),who(row.person)))+
      dataTable([t('Day','일차'),w('date'),w('time')],svc.schedule.filter(x=>x.type==='memorial'&&doc.memorials[x.index].id===id).map(x=>[x.rite,x.date,x.time]))
  }
  if(['roll','cards'].includes(key)){
    const row=at('events',id)
    const list=svc.assignments.filter(a=>doc.registrations[a.index].event===id&&(!a.reason||key==='roll'&&doc.registrations[a.index].attended)).map(a=>({...a,r:doc.registrations[a.index]}))
    title=row.title+' · '+row.date
    num=list.length
    body=key==='cards'?list.map(({r,number})=>box(who(r.person),row.title+(number?' · '+w('seat')+' '+number:''),`<p>${esc(r.prayer)}</p>`)).join(''):
      dataTable([w('registration'),w('person'),w('seat'),t('Present','참석')],list.map(({r,number})=>[r.id,esc(who(r.person)),number||'—',r.attended?'✓':'□']))
  }
  if(key==='person'){
    title=w('statement')+' · '+doc.day.slice(0,4)
    const s=book.statements[doc.people.indexOf(at('people',id))]
    body=box(who(id),id,paperLine(t('Total gifts','시주 합계'),won(s.total)))+
      dataTable(['ID',w('date'),w('fund'),w('amount')],s.items.map(i=>doc.entries[i]).map(x=>[x.id,x.date,w(x.fund),won(x.amount)]))
  }
  if(key==='entry'){
    const x=at('entries',id)
    if(!x||x.void)return
    title=t('Payment record','납부 기록')
    body=box(w(x.kind),x.id+' · '+x.date,paperLine(w('person'),who(x.person))+paperLine(w('fund'),w(x.fund))+paperLine(w('amount'),won(x.amount)))
  }
  if(key==='entries'){
    title=w('entries')
    const rows=ledgerRows();num=rows.length
    body=dataTable(['ID',w('date'),w('kind'),w('amount')],rows.map(x=>[x.id,x.date,w(x.kind),x.void?w('void'):won(x.kind==='expense'?-x.amount:x.amount)]))
  }
  if(key==='month'){
    title=t('Cashbook by month','월별 결산')
    const rows=moneyByMonth(doc)
    body=dataTable([t('Month','월'),w('opening'),t('Received','수입'),w('expense'),t('Closing','마감 잔액')],rows.map(x=>[x.month,won(x.opening),won(x.received),won(x.expense),won(x.closing)]))+
      dataTable([t('Month','월'),w('gift'),w('dues'),w('event'),w('income')],rows.map(x=>[x.month,won(x.gift),won(x.dues),won(x.event),won(x.income)]))
  }
  if(key==='balances'){
    title=w('balances')
    const rows=balanceRows();num=rows.length
    body=dataTable([w('person'),w('kind'),t('Paid','납부'),t('Balance','차액')],rows.map(x=>[esc(who(x.id)),esc(x.title),won(x.b.paid),won(x.b.balance)]))
  }
  if(['labels','letters'].includes(key)){
    title=key==='labels'?w('labels'):t('Mail drafts','편지 초안')
    const rows=eligible().filter(x=>x.channel==='letter').map(x=>doc.people[x.index])
    num=rows.length
    body=rows.map(p=>box(p.name,p.contact,key==='labels'?'':`<p>${esc(noticeBody(p))}</p>`)).join('')
  }
  if(!num||!body)return popup(t('No eligible records','출력할 내역이 없습니다.'),`<p>${t('Check holds, filters or permission dates.','보류 사유, 필터 또는 수신 동의 기간을 확인하세요.')}</p>`)
  popup(title,`<div id="paper"><small>${t('SYNTHETIC · DRAFT ONLY · NOT A TAX RECEIPT','모의 자료 · 검토용 · 세무 증빙 사용 불가')} · ${doc.day}</small><h2>${esc(title)}</h2>${body}</div><div class="actions">${btn('printNow',t('Print draft','초안 인쇄'),'solid','print')}</div>`)
}
let batch=null
function importSheet(){
  batch=null
  popup(t('Append Korean tables','종무 자료 일괄 추가'),`<p>${t('Paste one or more template tables with headers, or open UTF-8 TSV. Use unique IDs and synthetic data. Existing rows stay in place. To try the complete example, start a blank workspace first.','머리글과 함께 표를 붙여넣거나 UTF-8 TSV 파일을 여세요. 모의 자료와 고유 번호만 사용하세요. 기존 행은 보존됩니다. 전체 예시는 빈 자료에서 시작하세요.')}</p>
  <div class="actions">${btn('sheetSample',t('Example TSV','예시 TSV'),'line','file')}${btn('sheetFile',t('Open TSV','TSV 열기'),'line')}</div>
  <textarea id="paste" spellcheck="false" aria-label="${t('Paste tables','표 붙여넣기')}" placeholder="${t('Paste rows here','여기에 표를 붙여넣으세요')}"></textarea>
  <input hidden id="tsv" type="file" accept=".tsv,.txt"><div id="problem" role="alert"></div>
  <div class="actions">${btn('sheetPreview',t('Check rows','미리 검사'),'solid')}</div>`)
  const source=$('tsv')
  source.onchange=async()=>{
    const f=source.files[0]
    if(!f)return
    const paste=$('paste')
    try{
      if(f.size>2*1024*1024)throw Error()
      paste.value=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer())
    }catch{
      paste.value=''
      if(paste.isConnected)$('problem').textContent=t('Use a UTF-8 TSV up to 2 MiB.','UTF-8 TSV 파일은 최대 2 MiB입니다.')
    }
  }
}
function sheetPreview(){
  try{
    batch=appendSheets(doc,$('paste').value)
    popup(t('Confirm new records','추가 내역 확인'),dataTable([t('Table','구분'),t('Now','현재'),t('Add','추가'),t('After','합계')],types.map((k,i)=>[w(k),doc[k].length,batch.added[i],batch.next[k].length]))+
    `<p>${t('New records change this draft and clear its evidence badge. Review fees, recipients and lantern numbers again.','추가 후에는 검증 표시가 해제됩니다. 동참금, 수신처와 등번호를 다시 확인하세요.')}</p>
    <div class="actions">${btn('close',t('Cancel','취소'),'line')}${btn('append',t('Add records','자료 추가')+' · '+batch.count,'solid')}</div>`)
  }catch(e){
    const codes={
      header:t('Check the Korean header row.','머리글을 확인하세요.'),columns:t('Check the number of tab-separated fields.','탭으로 구분된 열 수를 확인하세요.'),
      size:t('The table exceeds the import limit.','표 크기 제한을 초과했습니다.'),empty:t('No data rows.','자료가 없습니다.'),
      number:t('Use an integer without separators.','쉼표 없이 정수를 입력하세요.'),cell:t('Check extra spaces, quotes or formulas.','공백, 따옴표나 수식을 확인하세요.'),
      choice:t('Use a value from the guide.','안내에 있는 값만 입력하세요.'),void:t('Use 0 or 1.','0 또는 1만 입력하세요.')
    }
    $('problem').textContent=[e.line?t('Line ','행 ')+e.line:'',e.field?w(e.field):'',codes[e.message]||t('Check IDs, dates, amounts and linked records.','번호 중복, 날짜, 금액과 연결 자료를 확인하세요.')].filter(Boolean).join(' · ')
  }
}
const passes=new Map()
let returnDraft
function resetDoors(){passes.clear();returnDraft=null}
function volunteer(id,create=false){
  const e=at('events',id)
  if(doc.day<e.date||doc.day>e.end)return popup(w('events'),`<p>${t('Choose an event in progress on the office day.','업무 기준일에 진행 중인 행사를 선택하세요.')}</p>`)
  if(create){
    let pass
    try{pass=issueDoor(doc,id)}
    catch{return popup(w('events'),`<p>${t('No confirmed places left to check in.','출석 대기 중인 확정 접수가 없습니다.')}</p>`)}
    passes.set(id,pass)
    download('door-'+pass.key.slice(0,8)+'.html',doorPage(pass,doorTemplate),'text/html;charset=utf-8')
  }
  const pass=passes.get(id)
  const details=pass?`<h3>${t('Clerk copy','담당자용')} · ${pass.key.slice(0,8)}</h3>
    <div class="actions">${btn('return:'+id,t('Review returned marks','출석 제안 검토'),'solid')}${btn('revoke:'+id,t('Invalidate here','여기서 무효화'),'line')}</div>
    ${dataTable([t('Place','번호'),w('person')],pass.links.map(({place,row})=>[place,esc(who(doc.registrations[row].person))]))}`:
    `<div class="actions">${btn('issue:'+id,t('Create numbered page','번호표 만들기'),'solid','file')}</div>`
  popup(t('Volunteer check-in','봉사자 출석 확인'),`<p>${esc(e.title)} · ${t('Only confirmed places still waiting to check in. Give each visitor the number from your clerk copy. Share only the numbered HTML page with the volunteer.','출석 전인 확정 접수만 표시합니다. 방문자에게 담당자용 표의 번호를 알려 주세요. 봉사자에게는 번호만 있는 HTML 파일만 전달하세요.')}</p>
  <p>${t('Keep this tab open. An edit, undo or reload invalidates all outstanding pages here. Returned marks are untrusted suggestions. Confirm attendance in person.','이 탭을 유지하세요. 수정, 실행 취소 또는 새로고침 시 발급한 번호표는 무효화됩니다. 회신은 제안일 뿐입니다. 실제 참석 여부를 확인하세요.')}</p>${details}`)
}
async function returned(id,f){
  const pass=passes.get(id)
  try{
    if(!pass||!f||f.size>16384)throw Error()
    const raw=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer())
    if(pass!==passes.get(id)||!$('pop').open)return
    const marks=reviewDoor(pass,doc,raw)
    returnDraft={pass,raw}
    popup(t('Confirm in person','실제 참석 확인'),`<p>${esc(at('events',id).title)} · ${pass.key.slice(0,8)} · ${t('Anyone with the file can suggest marks. Applying them closes this handoff and clears the proof badge.','파일이 있는 누구나 제안할 수 있습니다. 적용하면 이번 인계가 닫히고 검증 표시가 사라집니다.')}</p>`+
     dataTable([t('Place','번호'),w('person')],marks.map(({place,row})=>[place,esc(who(doc.registrations[row].person))]))+
     `<div class="actions">${btn('close',t('Cancel','취소'),'line')}${btn('applyMarks:'+id,t('Confirm attendance','출석 확정'),'solid')}</div>`)
  }catch{
    returnDraft=null
    popup(t('Marks not loaded','출석 제안 오류'),`<p>${t('Check the handoff label, active tab and place numbers. Nothing changed.','인계 번호, 현재 탭과 좌석 번호를 확인하세요. 자료는 그대로입니다.')}</p>`)
  }
}
function applyMarks(id){
  const pass=passes.get(id)
  if(!pass||pass!==returnDraft?.pass)return
  const marks=reviewDoor(pass,doc,returnDraft.raw)
  const copy=structuredClone(doc)
  for(const {row} of marks)copy.registrations[row].attended=true
  commit(copy)
  return detail('events',id)
}
function workDelta(){
  if(!dirty)return ''
  const initial=project(original.doc)
  const diff=(a,b)=>JSON.stringify(a)===JSON.stringify(b)?tag(t('Same','동일'),'muted'):tag(t('Changed','변경'),'warn')
  const rows=desks.map(k=>[w(k),diff(initial[k],model[k]),diff(perform(k,initial[k]),perform(k,model[k]))])
  return panel(t('Which work changed?','어떤 작업이 바뀌었나요?'),dataTable([t('Worker','작업'),t('Input','입력'),t('Result','결과')],rows)+
    `<p class="pad">${t('Local comparison with the opening file. Even if outputs match, a changed snapshot needs fresh authorization.','처음 자료와 로컬에서 비교합니다. 결과가 같아도 자료가 바뀌면 새 실행 허용이 필요합니다.')}</p>`)
}
function backupDialog(unlock){
  const title=unlock?t('Open protected backup','암호화 자료 열기'):t('Create protected backup','암호화 자료 저장')
  if(!lockSupported())return popup(title,`<p>${t('Web Crypto is unavailable here. Use an up-to-date local browser.','이 환경은 Web Crypto를 지원하지 않습니다. 최신 브라우저를 사용하세요.')}</p>`)
  const pass=(id,caption)=>`<label>${caption}<input id="${id}" type="password" autocomplete="new-password" maxlength="256" spellcheck="false" required></label>`
  popup(title,`<form id="backupForm" data-mode="${unlock?'open':'save'}" autocomplete="off">
    <p>${t('Only the .bell file is encrypted. The open tab, reports and JSON downloads remain readable. Use a unique passphrase of at least 14 characters. A lost passphrase cannot be recovered here.','이 기능은 .bell 파일만 암호화합니다. 현재 탭, 보고서와 JSON 파일은 암호화되지 않습니다. 다른 곳에서 사용하지 않은 14자 이상의 암호를 쓰세요. 암호 분실 시 복구할 수 없습니다.')}</p>
    ${unlock?`<label>${t('Backup file','암호화 파일')}<input id="protectedFile" type="file" accept=".bell" required></label>`:''}
    ${pass('passphrase',t('Passphrase','암호'))}
    ${unlock?'':pass('repeatPass',t('Confirm passphrase','암호 확인'))}
    <div id="problem" role="alert"></div>
    <div class="actions">${btn('close',t('Cancel','취소'),'line')}<button type="submit" class="solid">${unlock?t('Check file','파일 검사'):t('Encrypt and save','암호화 저장')}</button></div>
    </form>`)
}
let pendingRestore=null
async function handleBackup(form){
  const active=()=>form.isConnected&&$('pop').open&&$('backupForm')===form
  if(!active()||form.querySelector('button[type=submit]').disabled)return
  const unlock=form.dataset.mode==='open'
  const key=$('passphrase').value
  $('passphrase').value=''
  const same=unlock||$('repeatPass').value===key
  if(!unlock)$('repeatPass').value=''
  if(!same||[...key.trim()].length<14){
    $('problem').textContent=t('Enter a matching passphrase of at least 14 characters.','14자 이상의 동일한 암호를 입력하세요.')
    $('passphrase').focus()
    return
  }
  const button=form.querySelector('button[type=submit]')
  button.disabled=true
  $('problem').textContent=t('Working locally…','로컬 처리 중…')
  const current=doc
  try{
    if(unlock){
      const f=$('protectedFile').files[0]
      if(!f||f.size>maxBackup)throw Error()
      const other=await openBackup(new Uint8Array(await f.arrayBuffer()),key)
      if(!active()||doc!==current)return
      pendingRestore={source:current,other}
      popup(t('Restore this draft?','자료를 복원할까요?'),`<p>${other.day} · ${t('Restoring replaces the current draft, clears the proof badge and closes volunteer returns. Save your current work first.','현재 자료를 대체하고 검증 표시를 없애며 봉사자 출석 회신을 종료합니다. 현재 자료를 먼저 저장하세요.')}</p>`+
        dataTable([t('Table','구분'),t('Current','현재'),t('Backup','복원본')],types.map(k=>[w(k),doc[k].length,other[k].length]))+
        `<div class="actions">${btn('close',t('Cancel','취소'),'line')}${btn('confirmRestore',t('Restore draft','복원'),'solid')}</div>`)
    }else{
      const data=await sealBackup(current,key)
      if(!active()||doc!==current)return
      download('office.bell',data,'application/octet-stream')
      closeDialog()
      message(t('Encrypted download requested. Verify the backup before closing.','암호화 파일 저장을 요청했습니다. 창을 닫기 전에 백업을 확인하세요.'))
    }
  }catch{
    if(active()){
      $('problem').textContent=t('Check the passphrase and file. The current draft is unchanged.','암호와 파일을 확인하세요. 현재 자료는 변경되지 않았습니다.')
      $('passphrase').focus()
    }
  }finally{button.disabled=false}
}
function storage(){
  popup(t('Files & handoff','파일 · 인계'),`<p>${t('Keep snapshots private. They contain the complete local records. Changes live only in this tab until saved.','자료에는 로컬 전체 내역이 포함됩니다. 비공개로 보관하세요. 저장 전 변경 내용은 이 탭에서만 유지됩니다.')}</p>
    <div class="actions">${btn('protect',t('Encrypted backup','암호화 저장'),'solid','file')}${btn('unlock',t('Open backup','암호화 열기'),'line')}</div>
    <div class="actions">${btn('save',t('Plain JSON','일반 JSON 저장'),'line','file')}${btn('load',t('Open JSON','JSON 열기'),'line')}${btn('tables',t('Append tables','일괄 추가'),'line','plus')}</div>
    <div class="actions">${btn('changes',t('Review changes','변경 사항'),'line')}${btn('blank',t('New workspace','빈 자료 시작'),'plain')}${btn('restore',t('Restore opening data','처음 자료 복원'),'plain')}</div>
    <h3>${t('Verify a draft with OpenClaw','OpenClaw로 초안 검증')}</h3><p>${t('On a prepared Windows lab, place the saved snapshot at the following private path. Use only fictional data. Scan before authorizing.','설치된 Windows 환경에서 모의 자료만 아래 비공개 경로에 저장하세요. 실행 전에 검사 결과를 확인하세요.')}</p><code>.claw-lab/inbox/office.json</code>
    <code>node openclaw/judge.mjs --offline office scan</code><code>node office/run.mjs --batch FINGERPRINT</code>
    <p>${t('Use the fingerprint from the scan. Changing the snapshot stops release. Decisions stay in the local CLI.','검사에 표시된 지문을 입력하세요. 자료가 변경되면 인계가 중단됩니다. 인계는 로컬 명령으로만 결정합니다.')}</p>
    <h3>${t('Compare bank deposits','은행 내역 대사')}</h3><p>${t('Place a strict bank.csv with the snapshot. Active donations only. A TX- followed by six digits is a bank reference. Other codes stay unpaired.','입력 폴더에 정해진 형식의 bank.csv도 저장하세요. 유효 시주만 대사하며 TX- 뒤에 숫자 여섯 자리가 있는 거래번호만 연결합니다.')}</p>
    <code>node openclaw/judge.mjs --offline scan office</code><code>node judge/run.mjs --batch office FINGERPRINT</code>${btn('mapping',t('Check donation rows','대사 행 확인'),'line')}`)
}
function route(action){
  const [a,b,c]=action.split(':')
  if(['home','people','events','agenda','memorials','entries','balances','outreach','security'].includes(a))return go(a)
  switch(a){
    case 'protect':return backupDialog(false)
    case 'unlock':return backupDialog(true)
    case 'confirmRestore':{
      if(pendingRestore?.source===doc){
        const other=pendingRestore.other
        pendingRestore=null
        commit(other)
        go('home')
      }
      return
    }
    case 'moon':return popup(t('Korean lunar calendar','음양력 변환'),moonPicker(doc.day,''))
    case 'moonApply':return applyMoon()
    case 'anniversary':{
      const memorial=at('memorials',b)
      const proposal=nextAnniversary(memorial.date,doc.day)
      if(proposal)return editor('appointments','',{title:t('Memorial anniversary','기일')+' · '+memorial.id,date:proposal.solar,time:memorial.time})
      return
    }
    case 'volunteer':return volunteer(b)
    case 'issue':return volunteer(b,true)
    case 'revoke':passes.delete(b);return volunteer(b)
    case 'return':{
      const pick=document.createElement('input')
      pick.type='file';pick.accept='.json'
      pick.onchange=()=>returned(b,pick.files[0])
      return pick.click()
    }
    case 'applyMarks':return applyMarks(b)
    case 'tables':return importSheet()
    case 'sheetSample':return download('bellkeeper.tsv',template(),'text/tab-separated-values;charset=utf-8')
    case 'sheetFile':$('tsv').value='';return $('tsv').click()
    case 'sheetPreview':return sheetPreview()
    case 'append':if(batch){commit(batch.next);batch=null;go('home')}return
    case 'calendar':{
      const n=datesForView().length
      if(!n)return message(t('Select a view with appointments.','일정이 있는 보기를 선택하세요.'))
      return popup(t('Private calendar','비공개 일정'),`<p>${n} · ${t('Current view only. Uses Korean time and generic titles. Dates and service types remain sensitive. Import once into a private, offline calendar.','현재 보기만 저장합니다. 한국 시간 기준이며 이름 대신 일정 종류만 표시합니다. 날짜와 의식 종류도 민감할 수 있습니다. 오프라인 개인 달력에 한 번만 가져오세요.')}</p>${btn('ics',t('Save ICS','ICS 저장'),'solid','file')}`)
    }
    case 'ics':return download('office.ics',calendarFile(datesForView()),'text/calendar;charset=utf-8')
    case 'attend':{
      const copy=structuredClone(doc)
      const r=copy.registrations.find(x=>x.id===b)
      if(r.attended)delete r.attended
      else r.attended=true
      commit(copy)
      return detail('events',r.event)
    }
    case 'changes':{
      const rows=proofChanges(original.doc,doc)
      const changes={added:t('Added','추가'),edited:t('Changed','수정'),removed:t('Removed','삭제')}
      return popup(t('Changes since opening','처음 자료와 비교'),`<p>${rows.length} · ${t('Compares record IDs and fields with the opening snapshot. Values stay hidden.','처음 연 자료와 식별자 및 항목을 비교합니다. 값은 숨깁니다.')}</p>`+
        dataTable(['ID',t('Type','구분'),t('Change','변경'),t('Fields','항목')],rows.map(r=>[r.id,w(r.type),changes[r.action],esc(r.fields?.map(k=>k==='attended'?t('Attendance','출석'):w(k)).join(', ')||'—')])))
    }
    case 'blank':return popup(t('Start with a blank office?','빈 자료로 시작할까요?'),`<p>${t('Keeps the date. Save your current records first. You can undo this in the same tab.','기준일은 유지합니다. 현재 자료를 먼저 저장하세요. 이 탭에서는 실행 취소가 가능합니다.')}</p>${btn('empty',t('Start blank','시작'),'solid')}`)
    case 'empty':commit(blank(doc.day));return go('home')
    case 'menu':return document.querySelector('aside').classList.toggle('opened')
    case 'lang':ko=!ko;return shell()
    case 'new':return editor(b)
    case 'edit':return editor(b,c)
    case 'settings':return editor('settings')
    case 'detail':return detail(b,c)
    case 'family':return editor('people','',{family:at('people',b).family})
    case 'enroll':return editor('registrations','',{person:b})
    case 'register':return editor('registrations','',{event:b})
    case 'gift':return editor('entries','',{person:b,kind:'gift'})
    case 'pay':{
      const reg=c?at('registrations',c):null
      const account=reg?book.enrollments[doc.registrations.indexOf(reg)]:book.memberships[doc.people.indexOf(at('people',b))]
      return editor('entries','',{kind:reg?'event':'dues',person:b,registration:c,amount:account.balance})
    }
    case 'expiring':return go('events','expiring')
    case 'birthdays':return go('people','birthday')
    case 'history':return popup(who(b),entryTable(doc.entries.filter(x=>x.person===b)))
    case 'entry':{
      const x=at('entries',b)
      return popup(x.id+' · '+w(x.kind),paperLine(w('date'),x.date)+paperLine(w('reference'),x.reference)+paperLine(w('amount'),won(x.amount))+
        (x.person?paperLine(w('person'),who(x.person)):'')+`<div class="actions">${x.void?tag(w('void')):btn('voidAsk:'+b,t('Void entry','거래 취소'),'plain')+(['gift','dues','event'].includes(x.kind)?print('entry:'+b):'')}</div>`)
    }
    case 'voidAsk':return popup(t('Void this entry?','거래를 취소할까요?'),`<p>${b} · ${won(at('entries',b).amount)}</p><div class="actions">${btn('close',t('Keep','유지'),'line')}${btn('void:'+b,t('Void local entry','거래 취소'),'solid')}</div>`)
    case 'void':{
      const copy=structuredClone(doc)
      copy.entries.find(x=>x.id===b).void=true
      return commit(copy)
    }
    case 'funds':return popup(t('Totals by fund','계정별 합계'),dataTable([w('fund'),t('Received','수입'),w('expense'),t('Net','차액')],Object.entries(book.byFund).map(([k,v])=>[w(k),won(v.income),won(v.expense),won(v.income-v.expense)]))+paperLine(w('opening'),won(doc.opening))+paperLine(t('Closing','잔액'),won(book.closing)))
    case 'notice':{
      const p=doc.people.find(x=>x.id===b)
      if(!eligible().some(x=>doc.people[x.index]===p))return
      return popup(t('Notice preview','안내문 미리보기'),box(p.name,w(p.channel)+' · '+p.contact,`<p>${esc(noticeBody(p))}</p>`)+tag(t('Draft only · no sending','초안 · 발송 없음')))
    }
    case 'paper':return preview(b,c)
    case 'printNow':{
      $('print').innerHTML=$('paper').innerHTML
      closeDialog();window.print();$('print').innerHTML='';return
    }
    case 'csv':return exportCsv()
    case 'probe':{
      const proof=packet.proof
      const control=proof.control.targets[c]
      const cell=b==='control'?control:proof.jobs[b].worker.probes[c]
      const title=b==='control'?t('Control','대조군'):w(proof.jobs[b].worker.role)
      return popup(title+' → '+w(c),paperLine(t('User','사용자'),'UID 1000')+paperLine(t('Control file ID','대조군 파일 ID'),control.id)+paperLine(t('Observed file ID','관측 파일 ID'),cell.id)+paperLine(t('Result','결과'),cell.code||(cell.read?'READ OK':'+1 byte'))+
        `<p>${t('File hashes before and after the run','실행 전후 파일 해시')}</p><code>${proof.before[c]}</code><code>${proof.after[c]}</code>`+
        (b==='control'?'':`<p>${t('Policy SHA-256','정책 SHA-256')}</p><code>${proof.jobs[b].policy}</code>`))
    }
    case 'input':if(desks.includes(b))return popup(w(b),`<p>${t('Minimized fields before adding the run nonce.','실행 식별자 추가 전의 최소 입력입니다.')}</p><pre>${esc(JSON.stringify(model[b],null,2))}</pre>`);return
    case 'twins':return twins()
    case 'proof':return download('worker-proof.json',JSON.stringify(packet.proof,null,2))
    case 'mapping':return popup(t('Donation rows','시주 대사 행'),dataTable([t('Ledger','장부'),'ID',w('date'),w('amount'),w('reference')],giftRows(doc).map(x=>[x.row,x.entry,x.date,won(x.amount),x.ref||'—'])))
    case 'storage':return storage()
    case 'save':return download('office.json',JSON.stringify(doc,null,2)+'\n')
    case 'load':$('file').value='';return $('file').click()
    case 'restore':resetDoors();if(undo.length>=16)undo.shift();undo.push({doc,packet,dirty});doc=structuredClone(original.doc);packet=original.packet;dirty=false;calculate();return go('home')
    case 'undo':resetDoors();if(undo.length){({doc,packet,dirty}=undo.pop());calculate();go(screen)}return
    case 'close':return closeDialog()
  }
}
document.addEventListener('click',e=>{
  const hit=e.target.closest('button[data-a]')
  if(hit)route(hit.dataset.a)
  else if(!e.target.closest('aside'))document.querySelector('aside').classList.remove('opened')
})
document.addEventListener('submit',e=>{e.preventDefault();if(e.target.id==='editor')submit(e.target);if(e.target.id==='backupForm')handleBackup(e.target)})
document.addEventListener('change',e=>{
  if(e.target.id==='basis')refreshMoon()
  if(e.target.id==='filter'){filter=e.target.value;draw()}
  if(e.target.closest('form'))toggleFields()
})
document.addEventListener('compositionend',e=>{if(e.target.id==='query')e.target.dispatchEvent(new Event('input',{bubbles:true}))})
document.addEventListener('input',e=>{
  if(['basis','moonDate'].includes(e.target.id)){refreshMoon();return}
  if(e.target.id!=='query'||e.isComposing)return
  const p=e.target.selectionStart
  query=e.target.value;draw();$('query').focus();$('query').setSelectionRange(p,p)
})
$('pop').addEventListener('close',()=>{if(!$('pop').open){batch=null;pendingRestore=null;returnDraft=null;$('pop').replaceChildren()}})
$('file').onchange=async()=>{
  const f=$('file').files[0]
  if(!f)return
  try{
    if(f.size>2*1024*1024)throw Error()
    const raw=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer())
    commit(decode(raw));go('home')
  }catch{popup(t('File not loaded','파일 오류'),`<p>${t('Use a valid Bellkeeper office snapshot. Existing data is unchanged.','올바른 종무소 JSON 파일을 사용하세요. 기존 자료는 변경되지 않았습니다.')}</p>`)}
}
document.addEventListener('keydown',e=>{
  if(e.target.id==='moonDate'&&e.key==='Enter'){e.preventDefault();refreshMoon();return}
  if(e.key==='Escape')document.querySelector('aside').classList.remove('opened')
  if(!e.ctrlKey&&!e.metaKey&&!e.altKey&&!$('pop').open&&!e.target.matches('input,select,textarea')&&e.key.toLowerCase()==='e')go('security')
})
calculate()
shell()
