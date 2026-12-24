import {parse,prompts,example,reconcile} from './commands.js'

const $=q=>document.querySelector(q)
const safe=value=>String(value??'').replace(/[&<>"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]))
const money=n=>'₩'+n.toLocaleString('en-US')
const date=s=>new Date(s+'T00:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',month:'short',day:'numeric',year:'numeric'})
const sum=a=>a.reduce((total,r)=>total+BigInt(r.amount),0n)
const command=$('#command'),answer=$('#answer'),examples=$('#examples'),composer=$('#composer')
const token=location.hash.slice(1)||sessionStorage.getItem('deskSession')||''
history.replaceState(null,'','/')
if(token)sessionStorage.setItem('deskSession',token)
const icons={
 quill:'M4 20L17 7M5 19l2-9 8-7a4 4 0 0 1 6 6l-8 8zM10 12h6',
 receipt:'M5 3h14v18l-3-2-4 2-4-2-3 2zM9 8h6M9 12h6',
 clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 6v6l4 2',
 chart:'M4 3v17h17M8 16v-5M13 16V6M18 16V9',
 lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
 refresh:'M20 10a8 8 0 1 0-1 7M20 4v6h-6',
 household:'M12 3V1M7 4h10M7 17h10M12 17v5M8 4c-7 4-5 11 0 13M16 4c7 4 5 11 0 13M10 4c-3 5-3 9 0 13M14 4c3 5 3 9 0 13',
 donate:'M3 7h18v12H3zM3 7l13-4 1 4M21 11h-6v4h6',
 morning:'M4 5h16v15H4zM4 10h16M8 3v4M16 3v4M8 14h2M14 14h2',
 bank:'M3 8l9-5 9 5H3M6 11v6M12 11v6M18 11v6M3 20h18',
 greetings:'M3 5h18v14H3zM3 5l9 8 9-8',
 twins:'M4 20a5 5 0 0 1 10 0M12 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0M16 5a3 3 0 1 1 0 6M16 15q5 0 5 5'
}
const icon=k=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[k]+'"/></svg>'
for(const node of document.querySelectorAll('[data-icon]'))node.innerHTML=icon(node.dataset.icon)
const renderExamples=()=>{$('#promptlist').innerHTML=prompts.map(([k,name])=>'<button class="prompt" data-prompt="'+k+'"><i data-icon>'+icon(({settle:'receipt',report:'chart',dues:'clock'})[k]||k)+'</i>'+name+'</button>').join('')}
const button=(text,act,cls='btn')=>'<button class="'+cls+'" data-act="'+safe(act)+'">'+safe(text)+'</button>'
const link=(name,route)=>'<a class="btn" href="/book.html?open='+route+'">'+safe(name)+'</a>'
const line=(name,detail,value='')=>'<div class="row"><div><strong>'+safe(name)+'</strong><small>'+safe(detail)+'</small></div>'+value+'</div>'
const tag=text=>'<span class="chip">'+safe(text)+'</span>'
const card=body=>'<div class="card">'+body+'</div>'
const heading=(title,subtitle='')=>'<h1>'+safe(title)+'</h1><p class="sub">'+safe(subtitle)+'</p>'
const actions=html=>'<div class="actions">'+html+'</div>'
const note=s=>'<p class="note">'+safe(s)+'</p>'
const back=()=>actions(button('New task','home')+button('Print / Save PDF','print'))
const label={member:'Member',request:'Reservation',ledger:'Cash entry',receipt:'Receipt'}
let state,members,byId,ledger,requests,receipts,monthly,busy=false,pending,question,planner,watch
function freshExample(){
 const taken=new Set(members.map(m=>m.name.toLowerCase()))
 const pairs=[['John Kim','Mina Park'],['Alex Choi','Jamie Lee'],['Jin Song','Sora Han'],['Sophie Moon','Daniel Yun'],['Robin Kwon','Yuna Im'],['Hana Jeong','Ian Oh']]
 const pair=pairs.find(names=>names.every(name=>!taken.has(name.toLowerCase())))
 return pair?example.replace('John Kim',pair[0]).replace('Mina Park',pair[1]):''
}
const person=r=>byId.get(r.link)?.name||r.guest||'Unregistered'
const error=message=>{$('#error').hidden=!message;$('#error').textContent=message||''}
const host=async(path,data,signal)=>{
 const response=await fetch('/api/'+path,{method:data?'POST':'GET',headers:{Authorization:'Bearer '+token,'X-Desk-Instance':state?.instance||'','Content-Type':'application/json'},body:data?JSON.stringify(data):undefined,signal:signal||AbortSignal.timeout(20000)})
 const value=await response.json()
 if(response.status===401){sessionStorage.removeItem('deskSession');location.replace('/signed-out.html');throw Error('Session ended.')}
 if(!response.ok)throw Error(!/[가-힣]/.test(value.error||'')&&value.error||'Check the current book and the amounts. Keumkang could not confirm that request.')
 return value
}
const of=kind=>state.rows.filter(x=>x.kind===kind&&!x.deleted)
function install(s){
 state=s
 byId=new Map(s.rows.map(r=>[r.id,r]))
 members=of('member');ledger=of('ledger');requests=of('request');receipts=of('receipt').sort((a,b)=>b.rev-a.rev)
 monthly=s.today.slice(0,7)
 const paid=new Map()
 for(const r of ledger)if(r.requestId)paid.set(r.requestId,(paid.get(r.requestId)||0)+r.amount)
 for(const req of requests)req.due=req.amount-(req.openingPaid||0)-(paid.get(req.id)||0)
 $('#temple').textContent=of('office')[0]?.name||'Temple office'
 $('#date').textContent=date(s.today)+' · Seoul'
 $('#rev').textContent='Book revision '+s.version
 const total=sum(ledger.filter(e=>e.day===s.today&&e.flow==='in'))
 const slots=requests.filter(x=>byId.get(x.eventId)?.name==='Lotus lanterns').length
 const stat=(title,value,route)=>'<a href="/book.html?open='+route+'"><small>'+safe(title)+' ↗</small><strong>'+safe(value)+'</strong></a>'
 $('#stats').innerHTML=stat('Members',members.length,'member')+stat('Lotus lanterns',slots,'request')+stat('Received today',money(total),'ledger')
}
function show(page,html){
 document.body.dataset.page=page;error('')
 composer.hidden=page!=='home'
 examples.hidden=page!=='home'
 answer.innerHTML=html
 if(page!=='home')answer.focus({preventScroll:true})
 for(const b of document.querySelectorAll('.nav'))b.classList.toggle('current',b.dataset.view===page||b.dataset.view==='home'&&!['receipts','dues','report'].includes(page))
 window.scrollTo(0,0)
}
const refresh=async()=>install(await host('state'))
function home(){
 clearInterval(watch)
 question=null
 if(!command.value)command.value=freshExample()
 show('home','')
 updateHint()
}
function updateHint(){
 let task=null
 try{task=parse(command.value)}catch{}
 $('#go').textContent=task?.view?'Open review →':task?.ask?'Add details →':'Prepare plan →'
 const fee=state?.rows.find(r=>!r.deleted&&r.kind==='event'&&r.name==='Lotus lanterns')?.amount
 $('#hint').textContent=task?.view?'Read-only review of this book. No messages are sent.':task?.kind==='reserve'&&fee?'Lotus Hall · '+money(fee)+' per lantern · Enter only cash already received.':'Use an example below. Cash entries include a practice receipt.'
}
function proof(p){
 const v=p.proof
 return '<details class="audit"><summary>OpenClaw '+safe(v.version)+' · 3 restricted operations blocked</summary>'+
 '<p>OpenShell allocated the work from numbers only. Each test used a synthetic file in a disconnected guest. The worker could write its proposal only to its own output folder.</p>'+
 v.probes.map((q,i)=>line(['Read member directory','Write to ledger','Write to outbox'][i],'Test file '+q.id+' · User '+v.uid,tag(q.code))).join('')+
 '<code>OpenShell policy SHA-256 · '+safe(v.policy)+'</code><code>Sandbox SHA-256 · '+safe(v.sandbox)+'</code></details>'
}
function receipt(r){
 const parts=r.receiptLines.map(id=>byId.get(id))
 if(parts.some(x=>!x))return card('Receipt entry needs review.')
 return '<article class="receipt"><div class="title"><div class="kicker">PRACTICE · '+safe(r.code)+'</div>'+tag(r.state==='issued'?'Issued':'Cancelled')+'</div><h2>Cash receipt</h2>'+
 '<p>'+safe(r.issuer)+'<br>'+date(r.day)+'</p>'+line('Received from',r.name)+
 parts.map(x=>{const req=byId.get(x.requestId);return line(x.name+(req?.place?' · No. '+req.place:''),x.code+(req?' · '+req.code:''),money(x.amount))}).join('')+
 '<div class="title total"><strong>Amount received</strong><strong>'+money(r.amount)+'</strong></div>'+
 note('Practice book only. This document has no tax or legal value.')+'</article>'
}
function review(p){
 const plan=p.proof.plan
 const who=(x,kind)=>line(x.name,kind+(x.code?' · '+x.code:''),tag(x.isNew?'Register':'Use existing'))
 const items=plan.lines.map(l=>line(l.slot?'Lotus lantern · No. '+l.slot:p.description||'Cash donation',
  (p.reference?p.reference+' · ':'')+'Charge '+money(l.charge)+' · Balance '+money(l.charge-l.paid),'<b>'+money(l.paid)+' cash</b>')).join('')
 show('review',heading('Review before saving','Nothing has been written. This approval expires in five minutes.')+
 card('<h2>Household</h2>'+who(p.head,p.spouse?'Head of household':'Member')+(p.spouse?who(p.spouse,'Spouse'):'')+items+
 (plan.receipt?line('One receipt for '+p.head.name,'Balance after payment '+money(plan.due),'<b class="positive big">'+money(plan.receipt)+'</b>'):'')+
 note(p.changes+' new Keumkang records · '+date(p.day)+' · No message or money will be sent.'))+
 proof(p)+actions('<label><input type="checkbox" id="confirm">'+(plan.receipt?'I confirm the details and '+money(plan.receipt)+' cash received.':'I confirm these details.')+'</label>'+
 button('Cancel','cancel')+'<button class="primary" data-act="approve" disabled>Approve & save</button>'))
 $('#confirm').onchange=()=>{$('[data-act=approve]').disabled=!$('#confirm').checked}
 const start=Date.now()
 watch=setInterval(()=>{if(Date.now()-start>300000){pending=null;home();error('This plan expired. Prepare it again.')}},1000)
}
async function plan(intent){
 if(intent.ask){
   question=intent
   show('question',heading('What is the spouse’s name?','I will not add a person with a missing name.')+card('<label>Spouse of '+safe(intent.name)+'<input id="spouse" maxlength="60" autocomplete="off" placeholder="Full name"></label>'+actions(button('Cancel','home')+button('Prepare plan','spouse','primary'))))
   $('#spouse').focus();return
 }
 busy=true
 const start=Date.now()
 planner=new AbortController()
 const timeout=setTimeout(()=>planner?.abort(),302000)
 show('waiting',heading('Preparing your plan')+'<div class="wait"><div class="title"><h2>OpenClaw · NVIDIA OpenShell</h2><strong id="elapsed">0s</strong></div><progress aria-label="Planning"></progress><p>Starting an isolated worker and checking its proposal. This can take a minute or two.</p>'+note('Names and contact details stay in Keumkang. The book is unchanged until you approve.')+actions(button('Stop','stop'))+'</div>')
 const elapsed=setInterval(()=>{if($('#elapsed'))$('#elapsed').textContent=Math.floor((Date.now()-start)/1000)+'s'},1000)
 try{
   const p=await host('clerk',{op:'plan',intent,version:state.version,day:state.today},planner.signal)
   pending=p;review(p)
 }catch(e){home();error(planner.signal.aborted?'Stopped. Nothing was saved.':e.message)}
 finally{clearTimeout(timeout);clearInterval(elapsed);planner=null;busy=false}
}
async function decide(approve){
 const p=pending
 if(!p||approve&&!$('#confirm')?.checked)return
 clearInterval(watch)
 busy=true
 try{
   const data=await host('clerk',{op:approve?'approve':'cancel',ticket:p.ticket,version:p.version,day:p.day,confirmed:approve})
   pending=null
   if(!approve){home();error('Plan cancelled. Nothing was saved.');return}
   await refresh()
   const r=receipts.find(r=>data.items.some(x=>x.id===r.id))
   const rows=data.items.map(item=>{
     const row=byId.get(item.id)
     return line(label[item.kind]+' · '+item.code,(row?.name||'')+(row?.place?' · No. '+row.place:''),item.amount?money(item.amount):tag('Saved'))
   }).join('')
   show('saved','<div class="banner"><div class="kicker">SAVED IN KEUMKANG DESK</div><h1>'+data.items.length+' records saved</h1><p>'+safe(p.head.name)+' · '+(p.proof.plan.receipt?money(p.proof.plan.receipt)+' recorded · ':'')+money(p.proof.plan.due)+' still due on this task</p></div>'+
     actions(button('New task','home')+link('Members','member')+link('Requests','request')+link('Cashbook','ledger')+(r?button('Print receipt','print','primary'):''))+
     (r?receipt(r):'')+'<div class="noprint">'+card('<h2>Saved records</h2>'+rows)+proof(p)+'</div>')
   command.value=''
 }catch(e){pending=null;home();error(e.message+' Check Receipts and Cashbook before trying again.')}
 finally{busy=false}
}
function report(which){
 if(which==='home'){home();return}
 if(which.startsWith('receipt/')){
   const r=receipts.find(x=>x.id===which.slice(8))
   if(!r)throw Error('Receipt unavailable.')
   show('receipts',receipt(r)+actions(button('All receipts','receipts')+button('Print / Save PDF','print')))
   return
 }
 let html=''
 const month=new Date(state.today+'T00:00:00Z').toLocaleDateString('en-US',{month:'long',year:'numeric',timeZone:'UTC'})
 if(which==='receipts'){
   html=heading('Receipts','Issued from the local practice book.')+card(receipts.map(r=>line(r.name,r.code+' · '+date(r.day)+' · '+money(r.amount),button('View receipt','receipt/'+r.id))).join('')||'No receipts yet.')
 }else if(which==='report'){
   const entries=ledger.filter(x=>x.day.startsWith(monthly))
   const incoming=sum(entries.filter(x=>x.flow==='in')),outgoing=sum(entries.filter(x=>x.flow==='out'))
   const open=requests.filter(x=>x.day.startsWith(monthly)&&x.due>0)
   html=heading('Monthly financial report',month+' · Posted cashbook entries')+
   card(line('Income',entries.filter(x=>x.flow==='in').length+' entries',money(incoming))+line('Expenses',entries.filter(x=>x.flow==='out').length+' entries',money(outgoing))+line('Net cash flow','Income less expenses','<b class="big">'+money(incoming-outgoing)+'</b>')+
       line('Open charges',open.length+' requests made this month',money(open.reduce((s,r)=>s+BigInt(r.due),0n))))+
   card('<h2>Transactions</h2>'+entries.slice().reverse().map(x=>line(x.name,date(x.day)+' · '+x.code,(x.flow==='out'?'−':'')+money(x.amount))).join(''))+back()
 }else if(which==='dues'||which==='balances'){
   const all=which==='balances'
   const open=requests.filter(x=>(all||x.day.startsWith(monthly))&&x.due>0)
   html=heading('Outstanding balances',(all?'All dates':month)+' · By request date. '+open.length+' open requests.')+
    actions(button(all?'This month':'All dates',all?'dues':'balances'))+card(open.map(x=>{
     const m=byId.get(x.link)
     const channel=m?.allowText&&m.phone?'SMS':m?.allowPost&&m.address&&!m.addressUnknown?'Postal':''
     const draft=channel?channel+' draft · Hello '+m.name+', please check the remaining '+money(x.due)+' on request '+x.code+'. Thank you.':'No draft · Consent or contact details missing'
     return line(person(x)+' · '+money(x.due),x.name+' · '+x.code+' · '+draft,'<span class="noprint">'+button('Record cash','pay/'+x.code)+'</span>')
    }).join('')||'No open balances in this period.')+back()
 }else if(which==='morning'){
   const next=new Date(Date.parse(state.today+'T00:00:00Z')+86400000).toISOString().slice(0,10)
   const appointments=of('plan').filter(r=>r.day===next).sort((a,b)=>(a.time||'').localeCompare(b.time||''))
   const events=of('event').filter(r=>r.day<=next&&(r.end||r.day)>=next)
   html=heading('Tomorrow’s ceremony sheet',date(next)+' · Schedule and active event registrations')+
    card('<h2>Schedule</h2>'+(appointments.map(r=>line(r.name,r.place,r.time||'All day')).join('')||note('No appointments.')))+
    events.map(e=>{const list=requests.filter(r=>r.eventId===e.id&&r.day<=next&&(!r.end||r.end>=next));return card('<h2>'+safe(e.name)+'</h2>'+note((e.place||'')+' · '+list.length+' reservations')+list.map(r=>line((r.participants||[r.link]).map(id=>byId.get(id)?.name||person(r)).join(' & '),r.code,tag(r.place?'No. '+r.place:'Enrolled'))).join(''))}).join('')+back()
 }else if(which==='twins'){
   const found=new Map()
   for(const m of members){
    for(const key of [m.name.normalize('NFKC').replace(/\s/g,'').toLowerCase(),m.phone?.replace(/\D/g,'')].filter(Boolean)){
     const k=(/^\d+$/.test(key)?'Phone':'Name')+' '+key
     if(!found.has(k))found.set(k,[])
     found.get(k).push(m)
    }
   }
   const groups=[...found].filter(([,group])=>group.length>1)
   html=heading('Possible duplicate members',members.length+' records checked for identical normalized names or phone numbers. Nothing merged.')+card(groups.map(([key,list])=>line(key.split(' ')[0]+' match',list.map(m=>m.code+' · '+m.name).join(' / '))).join('')||'No exact matches found.')+actions(link('Review members','member')+button('New task','home'))
 }else if(which==='greetings'){
   const seen=new Set(),families=new Set(),drafts=[]
   for(const m of members){
     const family=m.link||m.id
     const sms=m.allowText&&m.phone?.replace(/\D/g,'')
     const postal=m.allowPost&&!m.addressUnknown&&m.address?.normalize('NFKC').toLowerCase().replace(/\s/g,'')
     if(!sms&&!postal||families.has(family))continue
     const destination=sms?'sms/'+sms:'post/'+postal
     if(seen.has(destination))continue
     seen.add(destination);families.add(family)
     drafts.push(line(m.name,'Happy Lunar New Year, '+m.name+'! Wishing you and your household peace and good health.',tag(sms?'SMS draft':'Postal draft')))
   }
   html=heading('Lunar New Year greetings','Drafts only. One per household and opted-in destination. Nothing is sent.')+card(drafts.join('')||'No eligible recipients. Open a member with an address to grant practice postal consent.')+actions(link('Review members','member')+button('New task','home'))
 }else if(which==='bank'){
   html=heading('Check today’s deposits','Local comparison only. Match the bank reference to the Keumkang cashbook code, then compare the amounts.')+card('<label>Bank CSV · reference,amount<input type="file" accept=".csv,text/csv" id="upload"></label><textarea rows="5" id="csv" aria-label="Deposit CSV" placeholder="reference,amount&#10;A000002,50000"></textarea>'+note('Only income recorded by bank transfer today is eligible. Duplicate references require review.')+actions(button('Load example','sample')+button('Compare deposits','match','primary')))+'<div id="matches"></div>'
 }else throw Error('Choose a supported task.')
 show(which,html)
 if(which==='bank')$('#upload').onchange=async()=>{
   const f=$('#upload').files[0]
   if(!f)return
   if(f.size>120000)return error('Choose a CSV under 120 KB.')
   try{const text=await f.text();if($('#csv'))$('#csv').value=text}catch{error('Could not read the CSV.')}
 }
}
const transfers=()=>ledger.filter(x=>x.flow==='in'&&x.day===state.today&&x.method==='계좌이체')
async function run(){
 const intent=parse(command.value)
 await refresh()
 if(intent.view)report(intent.view)
 else await plan(intent)
}
async function act(e){
 const b=e.target.closest('button')
 if(!b)return
 const op=b.dataset.act
 if(op==='stop'){planner?.abort();return}
 if(busy)return
 error('')
 if(op==='cancel'||op==='approve')return decide(op==='approve')
 if(pending){error('Approve or cancel the open plan first.');return}
 if(b.id==='go')return run()
 if(op==='spouse'){
   const fresh={...question,spouse:$('#spouse').value.trim()}
   if(!fresh.spouse)throw Error('Enter the spouse’s name.')
   delete fresh.ask
   return plan(fresh)
 }
 if(op==='print'){
   const fresh=await host('state')
   if(fresh.version!==state.version||fresh.today!==state.today||fresh.instance!==state.instance){
     install(fresh);home();throw Error('The book changed. Reopen the report before printing.')
   }
   window.print();return
 }
 if(b.dataset.prompt){
   const choice=prompts.find(x=>x[0]===b.dataset.prompt)
   command.value=choice[0]==='household'?freshExample()||choice[2]:choice[2];updateHint()
   if(parse(choice[2]).view)return run()
   command.focus();return
 }
 if(op==='sample'){$('#csv').value=['reference,amount',...transfers().map((r,i)=>r.code+','+(r.amount+(i===1?1000:0)))].join('\n');return}
 if(op==='match'){
   const v=$('#csv').value;$('#matches').textContent=''
   await refresh()
   const result=reconcile(v,transfers())
   const matches=result.filter(r=>r.issue==='Matched').length
   $('#matches').innerHTML=card('<h2>'+matches+' matched · '+(result.length-matches)+' for review</h2>'+result.map(r=>line(r.code,'Bank '+(r.bank?money(r.bank):'—')+' · Book '+(r.book?money(r.book):'—'),tag(r.issue))).join(''));return
 }
 if(op?.startsWith('pay/')){
   const code=op.slice(4)
   const row=requests.find(x=>x.code===code)
   command.value='Record '+money(row.due)+' cash for '+code+' and issue a receipt.'
   home();command.focus();return
 }
 if(b.id==='refresh'||b.dataset.view||op){
   await refresh()
   report(b.dataset.view||op||'home')
 }
}
let dispatching=false
function safeRun(fn){
 if(dispatching)return
 dispatching=true
 fn().catch(e=>error(e.message)).finally(()=>{dispatching=false})
}
document.addEventListener('click',e=>{
 if(e.target.closest('[data-act=stop]')){planner?.abort();return}
 if((busy||pending)&&e.target.closest('a')){e.preventDefault();error('Stop or finish the current plan before leaving.');return}
 safeRun(()=>act(e))
})
command.oninput=updateHint
command.onkeydown=e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();$('#go').click()}}
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(planner)planner.abort();else if(pending)$('[data-act=cancel]')?.click()}})
const sessionChannel=token&&'BroadcastChannel' in window?new BroadcastChannel('haeju-screen-'+token.slice(-16)):null
if(sessionChannel)sessionChannel.onmessage=e=>{if(e.data==='end'){sessionStorage.removeItem('deskSession');location.replace('/signed-out.html')}}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
renderExamples()
try{await refresh();home()}catch(e){error(e.message)}
