// Only the host-verified pages embed captures. Imported data can never supply
// labels, evidence, commands or policy combinations to this view.
const numRows = run => run.packet.input.bank.length + run.packet.input.ledger.length
const fact = (name,value) => `<div class="fact"><span>${name}</span><b>${value}</b></div>`
const digest = (name,value) => `<h3>${name}</h3><code>${value}</code>`
const reviewStatus=run=>run.delivered?t('Delivery acknowledged','인계 승인 완료'):t('Awaiting review','검토 대기')
function storyStrip() {
  const bar=$('story')
  bar.hidden=false
  const summary=btn('explain','equal',t('Explain totals','합계 분석'),'story-link')
  if(!capture){bar.innerHTML=summary;return}
  if(!atCapture()) {
    bar.innerHTML=summary+btn('restore','back',t('Return to the OpenClaw run','OpenClaw 실행으로 돌아가기'),'text')
    return
  }
  const {recheck:r}=capture
  bar.innerHTML=`<div>${icon('shield')}<strong>OpenClaw</strong><span>${capture.replay?t('· Recorded at review','· 검토 대기 시점 기록'):(r && !!capture.delivered!==!!r.delivered?t('· One packet pending','· 한 건 검토 대기'):'· '+reviewStatus(capture))}</span></div>`+
    summary+(r?btn('trace','next',t(`Trace ${r.caseId} · ${numRows(r)} of ${numRows(capture)} rows`,`${r.caseId} 추적 · ${numRows(capture)}행 중 ${numRows(r)}행`),'story-link'):'')+
    btn('evidence','lock',t('OpenShell evidence','OpenShell 실행 증거'),'story-link')
}
function inspectCapture(follow=false) {
  const run=follow?capture.recheck:capture
  const {id,proof:p,packet}=run
  const {control:c,worker:w}=p
  dialog(t('Run evidence','실행 증거'),`
    <div class="trace-tabs">${btn('evidence','',t('Original','첫 대사'),follow?'':'active')}
    ${capture.recheck?btn('second','',t('Receipt check','영수증 재대사'),follow?'active':''):''}
    ${btn('policies','',t('Compare policies','정책 비교'))}</div>
    <div class="source">${icon('shield')}${modeLabel()} · ${id}</div>
    ${capture.resumed||run.delivered?fact(t('Packet at verification','확인 당시 상태'),reviewStatus(run)):''}
    <p>${capture.resumed?t('Reopened and verified on this host. No new worker started.','기존 실행을 이 컴퓨터에서 재검증했습니다. 새 작업은 시작하지 않았습니다.'):capture.replay ? t('Recorded run rechecked offline. No sandbox started during replay.','저장된 실행을 오프라인에서 재검증했습니다. 재생 중에는 새 샌드박스가 실행되지 않습니다.') :
      t('OpenClaw started this OpenShell run. The packet awaits human review.','OpenClaw에서 OpenShell을 실행했습니다. 담당자의 검토를 기다립니다.')}</p>
    ${capture.toolCheck&&!follow?'<div class="tool-passed">'+icon('check')+t('Single-use dispatch · repeat blocked','일회용 실행 · 재사용 차단')+'</div>':''}
    <div class="proof-line"><div><strong>${numRows(run)}</strong>${t('Rows in','입력 행')}</div>
       <div><strong>${packet.report.matches.length}</strong>${t('Pairs','일치 쌍')}</div>
       <div><strong>${packet.report.reviews.length}</strong>${t('Exceptions','검토 건수')}</div>
       <div><strong>2</strong>${t('Denials','차단')}</div></div>
    ${fact(t('Same user and group','동일 사용자 및 그룹'), 'UID ' + c.uid + ' · GID ' + c.gid)}
    ${fact(t('Donor read','신도 정보 읽기') + ' · ' + c.read.id, 'OK → ' + w.read.code)}
    ${fact(t('Ledger write','장부 쓰기') + ' · ' + c.write.id, c.write.written + ' B → ' + w.write.code)}
    <p>${t('The control read a synthetic donor file and appended one byte to a ledger copy. After restoration, OpenShell denied both operations on the same files.','대조 실행에서 시험용 신도 파일을 읽고 장부 사본에 1바이트를 쓴 후 복원했습니다. OpenShell은 동일한 두 파일에서 이 작업을 차단했습니다.')}</p>
    <details><summary>${t('Unchanged ledger and report hashes','장부 무결성 및 보고서 해시')}</summary>
      ${digest(t('Ledger before','실행 전 장부'),p.ledgerBefore)}${digest(t('Ledger after','실행 후 장부'),p.ledgerAfter)}
      ${digest(t('Report','보고서'),packet.evidence.reportHash)}
      ${digest('Challenge',w.challenge)}${digest('Input',w.inputHash)}${digest('OpenShell',p.binaryHash)}
      ${digest('Policy',p.policyHash)}${digest('Rules',p.rulesHash)}${digest('Evidence',run.evidenceHash)}
      <p>${t('These are consistency checks. Independent verification requires a trusted host.','파일 사이의 일치 여부를 확인합니다. 독립적인 검증에는 신뢰할 수 있는 호스트가 필요합니다.')}</p>
    </details>
    <div class="actions">${btn('sample','back',t('Rehearsal','연습으로'),'border')}${capture.recheck?btn('trace','next',t('Trace the receipts','영수증 확인'),'solid'):btn('close','check',t('Done','완료'),'solid')}</div>`, 'proof-dialog')
}
function comparePolicies(index=0) {
  const trials=capture.trials
  const names=[t('Restricted','기본 제한'),t('Allow roster read','신도 파일 읽기 허용'),t('Allow ledger write','장부 쓰기 허용')]
  const selected=trials[index]
  const result=s=>s==='EACCES'?`<b class="block">EACCES</b>`:`<b class="allow">${s==='ALLOW'?'OK':'+1 B'}</b>`
  dialog(t('One permission at a time','권한을 하나씩 바꾸면'),`
    <div class="trace-tabs">${btn('evidence','',t('Original','첫 대사'))}
    ${capture.recheck?btn('second','',t('Receipt check','영수증 재대사')):''}
    ${btn('policies','',t('Compare policies','정책 비교'),'active')}</div>
    <p>${t('Three recorded OpenShell tests, each in a clean guest with the same synthetic gift. Select a policy to compare what the worker could do.','동일한 합성 보시금 한 건으로 별도 환경에서 기록한 실험입니다. 정책을 선택해 작업 권한을 비교하세요.')}</p>
    <div class="policy-grid">
    <div><span>${t('Policy','정책')}</span><span>${t('Read roster','신도 읽기')}</span><span>${t('Write ledger','장부 쓰기')}</span></div>
    ${trials.map((item,i)=>`<button data-act="trial${i}" aria-pressed="${i===index}"><span>${names[i]}</span>${result(item.rosterRead)}${result(item.ledgerAppend)}</button>`).join('')}
    </div>
    <div class="policy-explain">${[
      t('The worker completed the match with both probes blocked.','두 작업이 모두 차단되어도 대사는 완료됐습니다.'),
      t('The worker could read the synthetic roster. The ledger copy stayed unchanged.','시험용 신도 파일을 읽을 수 있었습니다. 장부 사본은 그대로입니다.'),
      t('The worker appended one byte to the disposable ledger copy. Roster access remained blocked.','시험용 장부 사본에 1바이트를 썼습니다. 신도 파일 읽기는 계속 차단됐습니다.')
    ][index]}</div>
    <h3>${t('Same report in all three tests','세 실험에서 동일한 보고서')}</h3>
    <code>${selected.reportSHA256}</code>
    <details><summary>${t('Selected policy and reproduction','선택한 정책과 재현 방법')}</summary>
    ${digest('Policy SHA-256',selected.policySHA256)}
    <p>${t('Run the separate test in the prepared Windows lab. This page only reads the recorded results.','Windows 실습 환경에서 별도 실험을 실행하세요. 이 화면은 기록된 결과만 표시합니다.')}</p>
    <code>node controls/run.mjs</code></details>`, 'proof-dialog')
}
function traceReceipt(view='straight') {
  const child=capture.recheck
  const item=capture.packet.report.reviews.find(r=>r.id===child.caseId)
  const actual=view==='verified'
  const count=item.bankIds.length
  const example=count===2 && !actual
  const swapped=view==='swapped'
  const first=lines.get(item.bankIds[0])
  const {report,input}=child.packet
  const linkFor=(id,i)=>example ? item.ledgerIds[swapped?1-i:i] : report.matches.find(m=>m.bankId===id).ledgerId
  const token=id=>input.bank.find(row=>row.id===id).ref
  const row=(id,ref)=>`<div class="receipt-row"><b>${id}</b><span>${ref||won(lines.get(id).amount)}</span></div>`
  const strands=item.bankIds.map((id,i)=>{
    const dest=item.ledgerIds.indexOf(linkFor(id,i))
    const y=28+56*i,z=28+56*dest
    return `<path class="thread${i%2}" d="M0 ${y} C44 ${y} 56 ${z} 100 ${z}"/>`
  }).join('')
  const diagram=count===2 ? `<div class="pairing ${actual?'verified':''}">
    <div>${item.bankIds.map(id=>row(id,actual?token(id):'')).join('')}</div>
    <svg aria-hidden="true" viewBox="0 0 100 112" preserveAspectRatio="none">${strands}</svg>
    <div>${item.ledgerIds.map(id=>row(id,actual?input.ledger.find(r=>r.id===id).ref:'')).join('')}</div>
  </div>`:''
  const facts=report.matches.map(m=>fact(m.bankId+' → '+m.ledgerId,won(m.amount))).join('')
  const comparison = example ? `<div class="pairing-copy">${t('Either pairing fits. The dates and amounts alone cannot identify the right receipt.','어느 쪽이든 금액과 날짜가 같습니다. 정확히 연결하려면 추가 증빙이 필요합니다.')}</div>
    <div class="actions">${btn('swap','sort',t('Swap pairs','연결 바꾸기'),'border')}${btn('reveal','next',t('Check receipts','영수증 확인'),'solid')}</div>` :
    `<div class="pairing-copy">${t('OpenClaw replaced the '+(capture.demo?'sample':'supplied')+' slip references with tokens and sent only these rows to a new OpenShell worker.',(capture.demo?'예시':'제공된')+' 증빙번호를 임시 코드로 바꿔 이 사례만 새 OpenShell 환경에서 다시 대사했습니다.')}</div>
    <div class="pair-results">${facts}</div>
    ${fact(t('Rows left out of the recheck','재대사에서 제외한 행'),String(numRows(capture)-numRows(child))+' / '+numRows(capture))}
    ${fact(t('Roster read and ledger write','신도 읽기 및 장부 쓰기'),t('Both denied','모두 차단'))}
    <p>${t('The original packet stays as it was. These pairs depend on the supplied references. No entries were posted.','원본은 그대로입니다. 추가 확인 결과는 검토자가 제공한 증빙번호에 따르며 장부에는 반영되지 않습니다.')}</p>
    <div class="actions">${count===2 ? btn('trace','back',t('Before','확인 전'),'border'):''}${btn('second','shield',t('Inspect this run','실행 증거 확인'),'solid')}</div>`
  const sub=actual ? t('New receipt evidence','추가 영수증 증빙') : t('Possible pairing '+(swapped?'B':'A'),'연결 예시 '+(swapped?'B':'A'))
  dialog(example?t('Which receipt belongs to '+first.id+'?',first.id+'의 영수증은 어느 쪽일까요?'):
    t(report.matches.length+(report.matches.length===1?' pair':' pairs')+' matched by reference',report.matches.length+'건 증빙번호 일치'),`
    <div class="case-stamp"><b>${child.caseId}</b> · ${first.date} · ${sub}</div>
    <div class="pair-head"><span>${t('Bank','입금')}</span><span>${t('Ledger','장부')}</span></div>
    ${diagram}
    ${example?`<div aria-live="polite" class="pair-label">${first.id} → ${linkFor(first.id,0)} · ${t('Difference','차액')} ${won(0)}</div>`:''}
    ${comparison}
    <small>${capture.replay?t('Recorded runs · offline replay','저장된 실행 · 오프라인 재생'):t('Results from this run · read only','이번 실행 결과 · 읽기 전용')}</small>`, 'proof-dialog '+(swapped?'swapped':''))
}
Object.assign(commands,{
  trace:()=>traceReceipt(capture.recheck.packet.report.matches.length===2?'straight':'verified'),
  swap:()=>traceReceipt(modal.className.includes('swapped')?'straight':'swapped'),
  reveal:()=>traceReceipt('verified'),second:()=>inspectCapture(true),
  policies:()=>comparePolicies(),trial0:()=>comparePolicies(0),trial1:()=>comparePolicies(1),trial2:()=>comparePolicies(2),
  restore:()=>replace(capture.packet)
})
