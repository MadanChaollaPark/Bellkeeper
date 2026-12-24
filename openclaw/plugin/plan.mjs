// Shared by the CLI, OpenClaw and offline desk. Only use verified reports.
// Never turn a zero delta or a plausible split into a posting or a match.
export function reviewPlan(report,lang='en') {
  if(!['en','ko'].includes(lang))throw Error('Choose en or ko.')
  const tr=(en,ko)=>lang==='ko'?ko:en
  const names={
    'Missing from ledger':'장부 기록 없음','Missing from bank':'입금 내역 없음',
    'Amount mismatch':'금액 불일치','Date mismatch':'날짜 불일치','Date and amount mismatch':'날짜 및 금액 불일치',
    'Possible bank duplicate':'입금 중복 의심','Possible ledger duplicate':'장부 중복 의심',
    'Reused reference':'거래번호 중복','Ambiguous deposits':'입금 구분 불가','Missing reference':'거래번호 없음'
  }
  const instructions={
    duplicate:tr('Check import history and the original receipts. Keep both copies while investigating.','가져오기 기록과 영수증 원본을 확인하고 두 내역을 모두 보존하세요.'),
    slip:tr('Request independent slip references before pairing.','별도 증빙번호를 확인한 뒤 연결하세요.'),
    split:tr('The subtotals agree. Check for a split payment or a combined receipt.','소계가 같습니다. 분할 납부나 합산 영수증인지 확인하세요.'),
    reused:tr('Verify every use of the repeated reference.','중복 거래번호에 해당하는 내역을 건별로 확인하세요.'),
    missing:tr('Check the statement period and adjacent posting dates.','조회 기간과 인접한 기장일의 기록을 대조하세요.'),
    compare:tr('Compare the original amount, date and receipt.','원래 금액과 날짜를 증빙에 대조하세요.'),
    manual:tr('Check the full group locally. The counts or scope prevent a slip recheck.','건수 또는 범위 제한으로 재대사할 수 없습니다. 전체 내역을 직접 대조하세요.')
  }
  let bankOver=0,ledgerOver=0,zeroCases=0
  const cases=report.reviews.map(r=>{
    if(!Object.hasOwn(names,r.reason))throw Error('Unknown reason')
    const b=r.bankIds.length,l=r.ledgerIds.length
    const delta=r.bankAmount-r.ledgerAmount
    if(delta>0)bankOver+=delta
    else if(delta<0)ledgerOver-=delta
    else zeroCases++
    const missingRef=['Ambiguous deposits','Missing reference'].includes(r.reason)
    const eligible=missingRef&&b>0&&b===l&&b<=32
    const task=eligible?'slip':missingRef?'manual':
      r.reason.startsWith('Possible ')?'duplicate':
      r.reason==='Reused reference'?(!delta&&b&&l&&((b===1)!==(l===1))?'split':'reused'):
      !b||!l?'missing':'compare'
    return {caseId:r.id,reason:tr(r.reason,names[r.reason]),bankMinusLedger:delta,
      bankRows:b,ledgerRows:l,requestEligible:eligible,task,next:instructions[task]}
  })
  const net=report.summary.bankTotal-report.summary.ledgerTotal
  if(net!==bankOver-ledgerOver || cases.length!==report.summary.reviewCount) throw Error('Review totals disagree.')
  cases.sort((a,b)=>Math.abs(b.bankMinusLedger)-Math.abs(a.bankMinusLedger)||Number(a.caseId.slice(1))-Number(b.caseId.slice(1)))
  const headline=!cases.length?(!report.summary.bankTotal?tr('No rows to compare.','대사할 내역이 없습니다.'):tr('Every row matched by reference.','모든 거래번호가 일치합니다.')):
    !net&&bankOver?tr('Differences cancel out. Review both sides.','차액이 서로 상쇄됩니다. 양쪽 내역을 확인하세요.'):
    !net?tr('Equal amounts still need supporting evidence.','금액이 같아도 증빙을 확인해야 합니다.'):
    tr('The totals differ. Review each case before making changes.','합계가 다릅니다. 수정하기 전에 각 건을 확인하세요.')
  return {headline,bankOver,ledgerOver,net,zeroCases,reviewCount:cases.length,
    eligible:cases.filter(x=>x.requestEligible).length,cases}
}
