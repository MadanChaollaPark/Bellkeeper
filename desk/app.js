const $ = id => document.getElementById(id)
const icons = {
  folder: 'M3 18V5h7l2 3h9v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Z M3 11h18',
  export: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  shield: 'M12 2 4 5v6q0 7 8 11 8-4 8-11V5Z M8.5 11.5l2.5 2.5 5-5',
  lock:'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3m-4 4v3',
  check:'M4 12l5 5L20 6', next:'M9 6l6 6-6 6', prev:'M15 6l-6 6 6 6',
  flag:'M5 21V4q4-2 7 0t7 0v10q-4 2-7 0t-7 0',
  close:'M6 6l12 12M6 18 18 6',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM15 15l6 6',
  back:'M19 12H4m6-6-6 6 6 6',
  keyboard:'M2 5h20v14H2ZM6 9h.2M10 9h.2M14 9h.2M18 9h.2M6 12h.2M10 12h.2M14 12h.2M18 12h.2M9 15h6',
  up:'M12 20V4m-6 6 6-6 6 6',
  down:'M12 4v16m-6-6 6 6 6-6',
  sort:'M8 19V5m-4 4 4-4 4 4m4-4v14m-4-4 4 4 4-4',
  bank:'M2 8l10-5 10 5ZM5 11v6m5-6v6m4-6v6m5-6v6M2 20h20',
  book:'M6 3h13v18H6a2 2 0 0 1-2-2V5q0-2 2-2Zm-2 16q0-2 2-2h13M9 3v14',
  equal:'M4 9h16M4 15h16'
}
const icon = name => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[name]}"/></svg>`
const btn = (act, name, label, cls='', title='') =>
  `<button data-act="${act}" class="${cls}" ${title ? `title="${title}" aria-label="${title}"` : ''}>${name ? icon(name) : ''}${label}</button>`
let ko = false
const t = (en,kr) => ko ? kr : en
const won = n => '₩' + n.toLocaleString('en-US')
const signed = n => (n<0?'−':n>0?'+':'') + won(Math.abs(n))
const translations = {
  'Amount mismatch':['금액 불일치','입금액과 영수증 금액을 원 단위로 대조하세요. 분할 납부나 입력 오류가 있는지 확인하세요.'],
  'Date mismatch':['날짜 불일치','입금일과 영수증 발행일, 기장일을 대조해 날짜 차이의 원인을 확인하세요.'],
  'Date and amount mismatch':['날짜 및 금액 불일치','거래 내역과 영수증의 거래번호, 금액, 기장일을 대조하세요.'],
  'Missing from bank':['입금 내역 없음','조회 기간과 결제 수단을 확인하고 장부 기록에 해당하는 입금 내역을 찾으세요.'],
  'Missing from ledger':['장부 기록 없음','장부에 추가하기 전에 미처리 영수증과 입금일 전후의 기록을 확인하세요.'],
  'Possible ledger duplicate':['장부 중복 의심','영수증 대장과 가져오기 기록을 입금 내역과 대조하세요. 중복이 의심되면 승인 담당자에게 알리세요.'],
  'Possible bank duplicate':['입금 중복 의심','입금 건수와 파일 기간이 겹치는지 확인한 뒤 집계하세요.'],
  'Ambiguous deposits':['입금 구분 불가','원본 영수증을 대조하고 각 입금의 고유 거래번호를 확인한 뒤 연결하세요.'],
  'Missing reference':['거래번호 없음','원본 거래 내역과 영수증을 찾아 거래번호를 확인한 뒤 연결하세요.'],
  'Reused reference':['거래번호 중복','모든 거래를 원본 영수증과 대조하고 중복된 거래번호를 확인한 뒤 연결하세요.']
}
const reason = r => r.reason ? t(r.reason,translations[r.reason]?.[0] || r.reason) : t('Exact match','일치')
const action = r => t(r.action,translations[r.reason]?.[1] || r.action)
const atCapture = () => capture && data === capture.packet
const modeLabel = () => atCapture() ? (capture.resumed?t('Reopened OpenShell','OpenShell 재확인'):capture.replay ? t('Recorded OpenShell','OpenShell 기록') : t('Fresh OpenShell','OpenShell 실행')) :
  !data.evidence ? t('Local rehearsal','로컬 연습') :
  data.evidence.mode==='openshell' ? t('OpenShell bundle','OpenShell 파일') : t('Local bundle','로컬 파일')
const statusLabel = s => s==='flag' ? t('Flagged','추가 확인') : s==='checked' ? t('Reviewed','검토함') : t('Open','미검토')
let data, lines, matches, visible, maximum, dates, selected, tab, marks, sort, page
const limit = 10
const delta = r => r.bankAmount-r.ledgerAmount
function load(next) {
  data = next
  const {input,report} = data
  lines = new Map()
  const days = []
  for(const r of [...input.bank,...input.ledger]) {
    lines.set(r.id,r)
    days.push(r.date)
  }
  days.sort()
  dates = [days[0],days.at(-1)]
  matches = report.matches.map(r=>({
    bankIds:[r.bankId],ledgerIds:[r.ledgerId],id:r.bankId,
    bankAmount:r.amount,ledgerAmount:r.amount
  }))
  maximum = report.reviews.reduce((n,r)=>Math.max(n,Math.abs(delta(r))),1)
  marks = new Map()
  reset(report.reviews.length || !matches.length ? 'review' : 'match')
}
function reset(kind) {
  tab = kind
  sort = 0
  page = 0
  selected = null
  $('filter').hidden = true
  $('query').value = ''
  render()
}
function period() {
  if(!dates[0]) return t('No entries','내역 없음')
  const format = d => ko ? d.replaceAll('-','.') : new Intl.DateTimeFormat('en-GB',{
    day:'numeric', month:'short', year:'numeric', timeZone:'UTC'
  }).format(new Date(d))
  return dates[0]===dates[1]?format(dates[0]):dates.map(format).join(' – ')
}
function render() {
  const {bankTotal:b,ledgerTotal:l,reviewCount:n,matchedAmount:m,matchedCount:c,quarantinedNotes:q} = data.report.summary
  document.documentElement.lang = t('en','ko')
  storyStrip()
  document.title = 'Bellkeeper · '+t('Temple donations','사찰 보시금')
  $('sub').textContent = t('Temple donations','사찰 보시금')
  $('tools').innerHTML = btn('evidence','shield',modeLabel(),'mode') +
    btn('import','folder',t('Open bundle','파일 열기'),'border')+
    btn('lang','',t('한국어','English'),'lang')+
    btn('keys','keyboard','','square',t('Keyboard shortcuts (?)','단축키 (?)'))
  const title = !lines.size ? t('No entries.','내역이 없습니다.') :
    b===l ? t('Totals agree.','합계가 일치합니다.') : t('Totals differ.','합계가 다릅니다.')
  const subtitle = n ? t(n===1?'1 case needs review.':n+' cases need review.',n+'건 확인 필요') :
    lines.size ? t('All entries match.','모든 내역이 일치합니다.') : ''
  $('intro').innerHTML = `<div><div class="eyebrow"><b>${t('Reconciliation','보시금 대사')}</b> <span></span> ${period()}</div>
    <h1>${title} <em class="${n?'':'green'}">${subtitle}</em></h1></div>`+
    btn('export','export',t('Export handoff','인계 파일 저장'),'solid')
  const metric = (name,label,value)=>`<div><span>${icon(name)}${label}</span><strong>${value}</strong></div>`
  const ratio = b ? m/b : 0
  const pct = new Intl.NumberFormat(t('en','ko'),{style:'percent',maximumFractionDigits:1}).format(ratio)
  const length = Math.max(won(b).length,won(l).length)
  $('balance').innerHTML = `
    <div class="metrics" style="--scale:${Math.min(1,12/length)}">
      ${metric('bank',t('Bank total','입금 합계'),won(b))}
      ${metric('book',t('Ledger total','장부 합계'),won(l))}
      ${metric('equal',t('Net difference','합계 차액'),signed(b-l))}
    </div>
    <div class="bar"><div style="width:${ratio*100}%"></div></div>
    <div class="legend"><span>${t('Matched','일치')} <b>${won(m)}</b> · ${c} ${t(c===1?'pair':'pairs','쌍')}</span>
      <span>${t('Bank amount in review','확인할 입금액')} <b>${won(b-m)}</b></span>
      <b>${b?t(pct+' matched','일치율 '+pct):'—'}</b>
    </div>`
  $('query').placeholder=t('Search by row, case, reference, date or amount','행, 사례, 거래번호, 날짜, 금액 검색')
  $('query').setAttribute('aria-label',$('query').placeholder)
  $('clear').innerHTML=icon('close')
  $('clear').setAttribute('aria-label',t('Close search','검색 닫기'))
  $('foot').innerHTML = `<div>${icon('lock')}${t('Names removed','이름 제외')}<i></i>${t(q===1?'1 memo quarantined':q+' memos quarantined','메모 '+q+'건 격리')}<i></i>${t('Read-only records','원본 읽기 전용')}</div>`+
    btn('evidence','shield',t('Inspect evidence','실행 증거 확인'),'text')
  renderRows()
}
function renderRows() {
  const {reviews} = data.report
  const review = tab==='review'
  const filter = $('query').value.trim().toLowerCase().replaceAll(',','')
  visible = review ? reviews : matches
  if(filter) visible = visible.filter(r=>[
    r.id, reason(r), r.bankAmount, r.ledgerAmount, ...(review?[statusLabel(marks.get(r.id))]:[]),
    ...r.bankIds.concat(r.ledgerIds).flatMap(id=>[id,lines.get(id).ref,lines.get(id).date,lines.get(id).amount])
  ].join(' ').toLowerCase().includes(filter))
  if(sort) visible = [...visible].sort((a,b)=>sort*(delta(a)-delta(b)))
  if(!visible.includes(selected)) selected = visible[0]
  page = Math.max(0, Math.floor(visible.indexOf(selected)/limit))
  const start = page*limit
  const tabButton = (name,label,count)=>`<button data-act="${name}" aria-pressed="${tab===name}">${label} <b>${count}</b></button>`
  $('tabs').innerHTML = tabButton('review',t('Review queue','검토 목록'),reviews.length)+
    tabButton('match',t('Matched','일치 내역'),matches.length)+
    btn('search','search','','square',t('Search (/)','검색 (/)'))
  const chart = r => {
    const d = delta(r)
    return `<div class="diff ${d>0?'positive':d<0?'negative':''}"><div class="axis"><i style="width:${Math.abs(d)/maximum*50}%"></i></div>${signed(d)}</div>`
  }
  const amount = (r,side)=>r[side+'Ids'].length?won(r[side+'Amount']):'—'
  const rows = visible.slice(start,start+limit).map((r,i)=>{
    const mark=marks.get(r.id)
    const id = r.bankIds[0] || r.ledgerIds[0]
    return `<tr data-row="${start+i}" class="${r===selected?'selected':''}">
      <td><button data-pick="${start+i}" aria-current="${r===selected}">${review?r.id:lines.get(id).ref}</button></td>
      <td>${review?reason(r):lines.get(id).date}</td>
      <td>${amount(r,'bank')}</td><td>${amount(r,'ledger')}</td>
      <td>${review?chart(r):r.bankIds[0]+' · '+r.ledgerIds[0]}</td>
      <td><span class="state ${review?mark||'open':'checked'}" title="${review?statusLabel(mark):reason(r)}">${!review||mark==='checked'?icon('check'):mark?icon('flag'):'○'}</span></td></tr>`
  }).join('')
  const difference = t('Bank − ledger','입금 − 장부')
  $('rows').innerHTML = rows ? `<table class="cases"><thead><tr>
    <th>${review?t('Case','번호'):t('Ref','거래번호')}</th><th>${review?t('Exception','사유'):t('Date','날짜')}</th>
    <th>${t('Bank','입금')}</th><th>${t('Ledger','장부')}</th>
    <th>${review?btn('sort',sort===0?'sort':sort===1?'up':'down',difference,'text',t('Sort by difference','차액순 정렬')):t('Rows','행 번호')}</th>
    <th>${t('Status','상태')}</th></tr></thead><tbody>${rows}</tbody></table>`:
    `<div class="empty">${filter?t('No results','검색 결과 없음'):review?t('No exceptions','검토할 사례 없음'):t('No exact matches','일치 내역 없음')}</div>`
  const flagged = [...marks.values()].filter(m=>m==='flag').length
  const summary = review ? `${reviews.length-marks.size} ${t('open','미검토')} · ${flagged} ${t('flagged','추가 확인')} · ${marks.size-flagged} ${t('reviewed','검토함')}` :
    t('Unique reference, same date and amount','고유 거래번호, 날짜, 금액 일치')
  $('paging').innerHTML = `<span>${summary}</span>`+(visible.length>limit?
    `<div>${btn('prev','prev','','square',t('Previous page','이전 페이지'))}${start+1}–${Math.min(start+limit,visible.length)} / ${visible.length}${btn('next','next','','square',t('Next page','다음 페이지'))}</div>`:
    btn('keys','',t('<kbd>J</kbd> <kbd>K</kbd> Navigate','<kbd>J</kbd> <kbd>K</kbd> 이동'),'navhint'))
  if(visible.length>limit) {
    document.querySelector('[data-act=prev]').disabled=!page
    document.querySelector('[data-act=next]').disabled=start+limit>=visible.length
  }
  detail()
}
function detail() {
  const r = selected
  if(!r) {
    $('detail').innerHTML = `<h2>${t('No selection','선택 항목 없음')}</h2>`
    return
  }
  const review = tab==='review'
  const mark = marks.get(r.id)
  const ids = r.bankIds.concat(r.ledgerIds)
  const ref = lines.get(ids[0]).ref
  const row = id=>{
    const {date, amount} = lines.get(id)
    return `<tr><td>${id[0]==='B'?t('Bank','입금'):t('Ledger','장부')}</td><td>${id}</td><td>${date}</td><td>${won(amount)}</td></tr>`
  }
  const side = (items,label)=>items.length?items.map(row).join(''):`<tr><td>${label}</td><td colspan="3">${t('No entry','기록 없음')}</td></tr>`
  const intro = review?t('Case ','사례 ')+r.id:t('Matched pair','일치 내역')
  const decision = (key,name,label)=>`<button aria-pressed="${mark===key}" data-act="${key}" class="${key==='checked'?'solid':'border'}">${icon(name)}${label}</button>`
  $('detail').innerHTML = `
    <div class="cap"><strong>${intro}</strong>
      <span>${review?statusLabel(mark):reason(r)}</span>
      ${btn('back','back',t('List','목록'),'mobile')}</div>
    <h2>${reason(r)}</h2>
    <div class="ref">${ref?t('Reference ','거래번호 ')+ref:t('No reference','거래번호 없음')}</div>
    <div class="entries"><table><tbody>${side(r.bankIds,t('Bank','입금'))}${side(r.ledgerIds,t('Ledger','장부'))}</tbody></table></div>
    <div class="total"><span>${t('Bank − ledger','입금 − 장부')}</span><b>${signed(delta(r))}</b></div>
    <p>${review?action(r):t('A unique reference links these two entries. Both the date and amount agree.','고유 거래번호가 두 내역을 연결합니다. 날짜와 금액도 일치합니다.')}</p>
    ${atCapture() && capture.recheck?.caseId === r.id ? btn('trace','next',t('See the receipt check','영수증 재대사 보기'),'trace-link') : ''}
    ${review && canRequest(r) ? btn('requestForm','folder',t('Request slip references','증빙번호 요청'),'trace-link'):''}
    ${review?`<div class="actions">${decision('flag','flag',mark==='flag'?t('Unflag','표시 해제'):t('Flag','추가 확인'))}${decision('checked','check',mark==='checked'?t('Reopen','다시 열기'):t('Mark reviewed','검토 완료'))}</div>`:''}
  `
}
const modal = $('modal')
const close = () => modal.close()
function dialog(title,body,style='') {
  modal.className=style
  modal.innerHTML = `<div class="dialog-head"><h2 id="modalTitle">${title}</h2>${btn('close','close','','square',t('Close','닫기'))}</div>${body}`
  if (!modal.open) modal.showModal()
  else modal.querySelector('[data-act=close]').focus({preventScroll:true})
  modal.scrollTop=0
}
function evidence() {
  if(atCapture()) return inspectCapture()
  const e = data.evidence
  const shell = e?.mode==='openshell'
  const row = (label,value)=>`<div class="fact"><span>${label}</span><b>${value}</b></div>`
  const denied = t('Reported denied','차단 보고됨')
  const absent = t('No runtime evidence','실행 증거 없음')
  dialog(t('Run evidence','실행 증거'),`
    <div class="source">${icon('shield')}${modeLabel()}</div>
    <p>${!e?t('Built from the sample CSVs. This rehearsal includes no sandbox capture.','예제 CSV로 만든 연습용 결과입니다. 샌드박스 실행 증거가 없습니다.'):
    shell?t('The imported file reports an OpenShell run with two denied operations.','가져온 파일에는 OpenShell 실행 중 두 작업이 차단되었다고 기록되어 있습니다.'):
    t('The file reports a local run. It contains no OpenShell denials.','로컬 실행 결과입니다. OpenShell 차단 기록이 없습니다.')}</p>
    ${row(t('Read donor records','신도 정보 읽기'),shell?denied:absent)}
    ${row(t('Write to ledger','장부 쓰기'),shell?denied:absent)}
    ${e?`<h3>${t('Report SHA-256 · recomputed and matched','보고서 SHA-256 · 재계산 일치')}</h3><code>${e.reportHash}</code>
      <p>${t('The desk checked the report against the minimized input and its hash. A JSON file cannot authenticate the run or prove enforcement. Check the original verifier logs.','최소화한 입력으로 보고서와 해시를 대조했습니다. JSON만으로는 실행 환경이나 실제 차단 여부를 인증할 수 없습니다. 원본 검증 로그를 확인하세요.')}</p>`:''}
    <h3>${t('Privacy boundary','개인정보 보호 범위')}</h3>
    <p>${t('Only row IDs, dates, amounts and reference tokens enter the desk. Names and raw references are excluded. Memo text is discarded before reconciliation.','행 번호, 날짜, 금액, 대체 거래번호만 사용합니다. 이름과 원래 거래번호는 제외하며 대사 전에 메모 내용을 삭제합니다.')}</p>
    ${row(t('Quarantined memos','격리된 메모'),data.input.quarantinedNotes)}
    <div class="actions">${e?btn('sample','back',t('Rehearsal','연습으로'),'border'):''}${btn('import','folder',t('Open bundle','파일 열기'),'solid')}</div>`)
}
function shortcuts() {
  dialog(t('Keyboard shortcuts','단축키'),[
    ['J / K',t('Next / previous row','다음 / 이전 행')],['F',t('Toggle flag','추가 확인 표시')],['R',t('Toggle reviewed','검토 완료 표시')],
    ['B',t('Explain totals','합계 분석')],['/',t('Search this list','목록 검색')],['E',t('Inspect evidence','증거 확인')],['Esc',t('Close search or dialog','검색 또는 창 닫기')],['?',t('Shortcuts','단축키')]
  ].map(([key,name])=>`<div class="fact"><span>${name}</span><kbd>${key}</kbd></div>`).join(''))
}
function handoff() {
  const n=data.report.reviews.length
  dialog(t('Export handoff','인계 파일 저장'),`
    <div class="source">${icon('export')}${modeLabel()} · ${n} ${t(n===1?'case':'cases','건')}</div>
    <p>${t('The CSV includes all exceptions, row IDs, amounts, next steps and your review marks. It excludes names, memos and matched entries. Keep the file private.','모든 검토 사례의 행 번호, 금액, 확인 사항과 검토 상태를 CSV로 저장합니다. 이름, 메모, 일치 내역은 제외됩니다. 파일을 안전하게 보관하세요.')}</p>
    ${atCapture()&&capture.recheck?`<p>${t('Includes the separate '+capture.recheck.caseId+' receipt comparison for review. The original case remains open.',capture.recheck.caseId+'의 별도 영수증 대사 결과도 포함합니다. 원래 검토 건은 유지됩니다.')}</p>`:''}
    ${btn('download','export',t('Download CSV','CSV 다운로드'),'solid')}
    <h3>${t('Resume on another shift','다음 근무자에게 검토 표시 전달')}</h3>
    <p>${t('Save marks separately and reopen them with this exact report. No names, amounts or approval receipts are included. Only load a file from a trusted reviewer.','검토 표시를 별도 파일로 저장한 뒤 같은 보고서에서 불러오세요. 이름, 금액, 승인 코드는 저장되지 않습니다. 신뢰할 수 있는 검토자의 파일만 불러오세요.')}</p>
    ${fact(tallyLabel(),marks.size+' / '+n)}
    <div class="actions">${btn('save','export',t('Save marks','표시 저장'),'border')}${btn('resume','folder',t('Load marks','표시 불러오기'),'border')}</div>`)
}
const tallyLabel = () => t('Cases marked','표시한 사례')
async function checksum(value) {
  const bytes = new TextEncoder().encode(JSON.stringify(value))
  const digest = await crypto.subtle.digest('SHA-256',bytes)
  return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')
}
function markScope() {
  const rows = items => items.map(r=>[r.id,r.date,r.amount,r.ref])
  // Include both runs and their origin. The same totals or report alone cannot identify a shift.
  return checksum([atCapture() ? [capture.id,capture.evidenceHash,capture.recheck?.evidenceHash] : null,
    data.evidence?.mode, data.evidence?.reportHash, data.input.quarantinedNotes,
    rows(data.input.bank),rows(data.input.ledger),data.report.reviews.map(r=>[r.id,r.reason,r.bankIds,r.ledgerIds])])
}
async function encodeMarks(entries) {
  const ordered = [...entries].sort(([a],[b])=>a.localeCompare(b,'en'))
  const content = {format:'bellkeeper-marks-1', scope:await markScope(), marks:ordered}
  return JSON.stringify({...content,checksum:await checksum(content)})+'\n'
}
async function saveMarks() {
  try {
    const active=data
    const records=await encodeMarks(marks)
    if(active!==data) return
    saveFile('bellkeeper-marks.json',records,'application/json')
  } catch { notice(t('Cannot save marks. Check browser support.','저장할 수 없습니다. 브라우저 지원 여부를 확인하세요.')) }
}
$('progress').onchange=async e=>{
  const file=e.target.files[0]
  e.target.value=''
  if(!file) return
  const active=data
  try {
    if(file.size>8*1024*1024) throw Error('Size')
    const src=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())
    const {marks:entries}=JSON.parse(src)
    const allowed=new Set(active.report.reviews.map(r=>r.id))
    if(!Array.isArray(entries) || entries.length>allowed.size) throw Error('Cases')
    const restored=new Map()
    for(const pair of entries) {
      if(!Array.isArray(pair) || pair.length!==2 || !allowed.delete(pair[0]) ||
        !['flag','checked'].includes(pair[1])) throw Error('Invalid mark')
      restored.set(...pair)
    }
    if(src!==await encodeMarks(restored) || data!==active) throw Error('Wrong run')
    if(marks.size && !confirm(t('Replace all current marks with this file?', '현재 검토 표시를 파일 내용으로 바꿀까요?'))) return
    marks=restored
    close()
    reset('review')
    notice(tallyLabel()+' · '+marks.size)
  } catch {
    dialog(t('Marks not loaded','검토 표시를 불러오지 못했습니다'),`<p>${t('Use the unchanged marks file from this report. Your current marks are intact.','이 보고서에서 저장한 원본 표시 파일을 선택하세요. 현재 표시는 유지됩니다.')}</p>${btn('export','back',t('Back to handoff','인계 화면으로'),'border')}`)
  }
}
function download() {
  const headers = t(['Source','Report SHA-256','Case','Status','Exception','Bank rows','Ledger rows','Bank KRW','Ledger KRW','Bank minus ledger KRW','Next step'],
    ['출처','보고서 SHA-256','사례','검토 상태','사유','입금 행','장부 행','입금액','장부 금액','차액','확인 사항'])
  const lines = data.report.reviews.map(r=>[modeLabel(),data.evidence?.reportHash||'',r.id,statusLabel(marks.get(r.id)),reason(r),
    r.bankIds.join(' '),r.ledgerIds.join(' '),r.bankAmount,r.ledgerAmount,delta(r),action(r)])
  if(atCapture()&&capture.recheck) {
    const child=capture.recheck
    const pairs=child.packet.report.matches.map(m=>m.bankId+' → '+m.ledgerId).join(' / ')
    headers.push(...t(['Original run','Receipt run','Additional pairs for review only','Receipt report SHA-256'],
      ['원본 실행','영수증 재실행','추가 일치 내역 (검토용)','영수증 보고서 SHA-256']))
    for (const row of lines) row.push(capture.id,...(row[2]===child.caseId?[child.id,pairs,child.packet.evidence.reportHash]:['','','']))
  }
  const csv = [headers,...lines].map(line=>line.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(',')).join('\r\n')
  saveFile('bellkeeper-'+(data.evidence?.mode||'rehearsal')+'-handoff.csv','\uFEFF'+csv,'text/csv;charset=utf-8')
}
function saveFile(name,content,type) {
  const a = document.createElement('a')
  const url = URL.createObjectURL(new Blob([content],{type}))
  a.href=url
  a.download=name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
  close()
}
let timer
function notice(message) {
  clearTimeout(timer)
  $('notice').textContent=message
  timer=setTimeout(()=>$('notice').textContent='',3200)
}
function pick(i,scroll=false,focus=false) {
  if(!visible[i]) return
  selected=visible[i]
  renderRows()
  const button=document.querySelector('[data-pick="'+i+'"]')
  if(focus) button.focus({preventScroll:true})
  if(scroll && matchMedia('(max-width: 920px)').matches) {
    $('detail').focus({preventScroll:true})
    $('detail').scrollIntoView({block:'start'})
  } else if(focus) button.scrollIntoView({block:'nearest'})
}
function triage(key) {
  if(tab!=='review' || !selected) return
  const {id}=selected
  if(marks.get(id)===key) marks.delete(id)
  else marks.set(id,key)
  renderRows()
  notice(id+' · '+statusLabel(marks.get(id)))
}
function search() {
  $('filter').hidden=false
  $('query').focus()
  $('query').select()
}
function clearSearch() {
  $('filter').hidden=true
  $('query').value=''
  renderRows()
  document.querySelector('[data-act=search]').focus()
}
const commands={
  evidence, keys:shortcuts, export:handoff, download, close, search,
  save:saveMarks, resume(){ $('progress').click() },
  lang(){ko=!ko;render()},
  review(){reset('review')},match(){reset('match')},
  sort(){sort=sort===0?-1:sort===-1?1:0;selected=null;renderRows()},
  prev(){pick((page-1)*limit)},next(){pick((page+1)*limit)},
  flag(){triage('flag')},checked(){triage('checked')},
  import(){close();$('file').click()},
  sample(){replace(sample)},
  back(){pick(visible.indexOf(selected),false,true)}
}
document.addEventListener('click',e=>{
  const go=e.target.closest('[data-case-link]')
  if(go)return openCase(go.dataset.caseLink)
  const row=e.target.closest('[data-row]')
  const button=e.target.closest('[data-act]')
  if(row) pick(Number(row.dataset.row),true,e.detail===0)
  else if(button) {
    const key=button.dataset.act
    commands[key]()
    if(e.detail===0 && modal.open) {
      const next = modal.querySelector('[data-act="'+key+'"]')
      if(next) next.focus({preventScroll:true})
    }
    if(e.detail===0 && !modal.open && key!=='search' && key!=='back') {
      document.querySelector('[data-act="'+key+'"]')?.focus({preventScroll:true})
    }
  }
})
$('query').oninput=renderRows
$('clear').onclick=clearSearch
document.addEventListener('keydown',e=>{
  if(modal.open || e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return
  if(e.key==='Escape' && !$('filter').hidden) return clearSearch()
  if(e.target===$('query')) {
    if(e.key==='Enter' && selected) pick(visible.indexOf(selected),true,true)
    return
  }
  const key=e.key.toLowerCase()
  if(key==='j' || key==='k') pick(visible.indexOf(selected)+(key==='j'?1:-1),false,true)
  else if(e.repeat) return
  else if(key==='f' || key==='r') triage(key==='f'?'flag':'checked')
  else if(key==='b') explain()
  else if(key==='e') evidence()
  else if(key==='?') shortcuts()
  else if(key==='/') search()
  else return
  e.preventDefault()
})
function replace(next) {
  if(marks.size && !confirm(t('Switching clears your review marks. Continue?','파일을 바꾸면 검토 표시가 지워집니다. 계속하시겠습니까?'))) return false
  close()
  load(next)
  return true
}
function same(a,b) {
  if(a===b) return true
  if(!a || !b || typeof a!=='object' || typeof b!=='object' || Array.isArray(a)!==Array.isArray(b)) return false
  const keys=Object.keys(a)
  return keys.length===Object.keys(b).length && keys.every(k=>Object.hasOwn(b,k) && same(a[k],b[k]))
}
async function loadBundle(value) {
  const source=structuredClone(value)
  const {input,evidence:e}=source
  const report=calculate(input)
  const mode=e.mode
  if(!['local','openshell'].includes(mode)) throw Error('Invalid mode')
  const bytes=new TextEncoder().encode(JSON.stringify(report,null,2)+'\n')
  const hash=await crypto.subtle.digest('SHA-256',bytes)
  const reportHash=Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('')
  const evidence={verified:true,mode,reportHash,denials:mode==='local'?[]:['donor-read','ledger-write']}
  if(!same({input,report,evidence},source)) throw Error('Invalid bundle')
  return replace({input,report,evidence})
}
window.Bellkeeper=Object.freeze({loadBundle})
$('file').onchange=async e=>{
  const file=e.target.files[0]
  if(!file) return
  e.target.value=''
  try {
    if(file.size>64*1024*1024) throw Error('Size')
    const source=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())
    let keys=0
    const value=JSON.parse(source,(key,value,context)=>{
      if(typeof value==='number' && context && !/^(0|[1-9][0-9]*)$/.test(context.source)) throw Error('Number')
      if(value && typeof value==='object' && !Array.isArray(value)) keys+=Object.keys(value).length
      return value
    })
    // Legal bundle values contain no colons. Reject duplicate keys lost in parsing.
    for(const c of source) if(c===':') keys--
    if(keys!==0) throw Error('Keys')
    if(await loadBundle(value)) evidence()
  } catch {
    dialog(t('Bundle not opened','파일을 열 수 없습니다'),`<p>${t('Choose a UTF-8 JSON bundle up to 64 MiB with minimized input, matching report, and verifier output. The current desk is unchanged.','최소화된 입력, 일치하는 보고서, 검증 결과를 담은 64 MiB 이하의 UTF-8 JSON 파일을 선택하세요. 현재 내역은 유지됩니다.')}</p>${btn('import','folder',t('Try again','다시 선택'),'solid')}`)
  }
}
