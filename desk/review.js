function canRequest(r) {
  return atCapture() && !capture.demo && !capture.replay && capture.recheck?.caseId!==r.id &&
    ['Ambiguous deposits','Missing reference'].includes(r.reason) &&
    r.bankIds.length>0 && r.bankIds.length<=32 && r.bankIds.length===r.ledgerIds.length
}
function requestForm(){
  if(!canRequest(selected))return
  const name=capture.id+'-'+selected.id+'.json'
  dialog(t('Request slip references','증빙번호 요청'),`
    ${fact(t('Case','사례'),selected.id)}
    ${fact(t('Bank rows','입금 행'),String(selected.bankIds.length))}
    ${fact(t('Ledger rows','장부 행'),String(selected.ledgerIds.length))}
    <p>${t('Use separate synthetic test slips. Enter each code once on each side, in the matching blank. Never guess a code from the amount.','별도 시험용 증빙에서 번호를 확인하고 양쪽의 해당 빈칸에 한 번씩 입력하세요. 금액으로 번호를 추측하지 마세요.')}</p>
    <p>${t('Save the completed form privately as UTF-8 JSON here.','작성한 양식을 아래 위치에 UTF-8 JSON으로 안전하게 저장하세요.')}</p>
    <code>.claw-lab/receipts/${name}</code>
    <p>${t('Run locally from the project folder. Only this group will be compared.','프로젝트 폴더에서 실행하면 이 사례만 다시 대사합니다.')}</p>
    <code>node judge/run.mjs --recheck ${capture.id} ${selected.id}</code>
    <div class="actions">${btn('blankForm','export',t('Save blank form','빈 양식 저장'),'solid')}</div>`,'proof-dialog')
}
function blankForm(){
  if(!canRequest(selected))return
  const blank=rows=>Object.fromEntries(rows.map(id=>[id,'']))
  const form={ticket:capture.id,evidenceHash:capture.evidenceHash,caseId:selected.id,
    bank:blank(selected.bankIds),ledger:blank(selected.ledgerIds)}
  saveFile(capture.id+'-'+selected.id+'.json',JSON.stringify(form,null,2)+'\n','application/json')
}
function openCase(id){
  const item=data.report.reviews.find(r=>r.id===id)
  if(!item)return
  close()
  reset('review')
  pick(visible.indexOf(item),true,true)
}
function explain(filter='all',offset=0){
  const plan=reviewPlan(data.report,ko?'ko':'en')
  const groups={
    all:[t('All','전체'),plan.cases],
    offset:[t('Zero difference','차액 0원'),plan.cases.filter(c=>!c.bankMinusLedger)],
    slips:[t('Slip checks','증빙 확인'),plan.cases.filter(c=>c.requestEligible)]
  }
  const list=groups[filter][1]
  const end=Math.min(list.length,offset+6)
  const max=Math.max(plan.bankOver,plan.ledgerOver,1)
  const item=(key,label,val)=>`<div class="balance-item ${key}"><span>${label}</span><strong>${won(val)}</strong>
    <div><i style="width:${val/max*100}%"></i></div></div>`
  const row=c=>`<button class="brief-case" data-case-link="${c.caseId}">
    <b>${c.caseId}</b><span>${c.reason}<small>${c.next}</small></span><strong>${signed(c.bankMinusLedger)}</strong></button>`
  dialog(t('Explain totals','합계 분석'),`
    <p class="brief-title">${plan.headline}</p>
    <div class="balance-compare">
      ${item('plus',t('Bank higher by','입금 초과액'),plan.bankOver)}
      ${item('minus',t('Ledger higher by','장부 초과액'),plan.ledgerOver)}
      ${fact(t('Net difference','합계 차액'),signed(plan.net))}
    </div>
    <p>${t('These are differences within cases. Even a balanced case may contain the wrong receipt.','사례별 차액을 합산한 결과입니다. 차액이 없어도 영수증 연결은 틀릴 수 있습니다.')}</p>
    <div class="brief-filters">${Object.entries(groups).map(([k,[name,rows]])=>`<button data-act="group${k}" aria-pressed="${k===filter}">${name} · ${rows.length}</button>`).join('')}</div>
    <div class="brief-list">${list.slice(offset,end).map(row).join('')||`<p>${t('No cases in this group.','해당하는 사례가 없습니다.')}</p>`}</div>
    ${list.length>6?`<div class="brief-pages">${offset?btn('briefPrev','prev',t('Back','이전'),'border'):''}<span>${offset+1}–${end} / ${list.length}</span>${end<list.length?btn('briefNext','next',t('Next','다음'),'border'):''}</div>`:''}
    <small>${t('Open a case to check its rows. The original report stays unchanged.','사례를 열어 행을 대조하세요. 원본 보고서는 변경되지 않습니다.')}</small>`, 'proof-dialog brief-dialog')
  commands.briefPrev=()=>explain(filter,Math.max(offset-6,0))
  commands.briefNext=()=>explain(filter,end)
}
Object.assign(commands,{
  requestForm,blankForm,explain:()=>explain(),groupall:()=>explain(),
  groupoffset:()=>explain('offset'),groupslips:()=>explain('slips')
})
