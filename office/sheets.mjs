import {types,validate} from './model.mjs'
import {sample} from './sample.mjs'

// A Bellkeeper interchange template, independent of any vendor database.
const columns={
  people:['신도번호 이름 세대번호 모듬 상태 생일예정일 월회비 수신동의 동의만료일 모의연락처','id name family group status birthday due channel until contact'],
  events:['행사번호 제목 구분 날짜 시간 종료일 정원 동참금','id title kind date time end capacity fee'],
  registrations:['접수번호 신도번호 행사번호 등번호 축원문 상태','id person event seat prayer status'],
  memorials:['영가번호 신도번호 이름 관계 별세일 시간','id person name relation date time'],
  entries:['거래번호 거래일 구분 신도번호 접수번호 회비월 금액 계정 참조번호 취소','id date kind person registration period amount fund reference void'],
  appointments:['일정번호 제목 날짜 시간','id title date time']
}
const enums={
  group:{lotus:'연꽃',pine:'소나무',youth:'청년',guest:'방문'},
  status:{active:'활동',paused:'휴면',guest:'방문',cancelled:'취소'},
  channel:{none:'없음',letter:'우편',sms:'문자'},
  kind:{gift:'시주',event:'동참금',dues:'회비',income:'수입',expense:'지출',lantern:'연등',prayer:'기도',retreat:'수련',service:'법회'},
  fund:{general:'일반',building:'불사',relief:'구호',meals:'공양'}
}
const header=key=>columns[key][0].replaceAll(' ','\t')
const fieldsFor=key=>columns[key][1].split(' ')
export function template(typesToUse=types){
  const demo=sample()
  return '\uFEFF'+typesToUse.map(k=>[header(k),...demo[k].map(x=>fieldsFor(k).map(f=>{
    const v=x[f]
    return f==='void'?Number(v):enums[f]?.[v]||v
  }).join('\t'))].join('\r\n')).join('\r\n\r\n')+'\r\n'
}
export class SheetError extends Error {
  constructor(code,line=0,field=''){
    super(code)
    this.line=line
    this.field=field
  }
}
function convert(x,key,line){
  if(x!==x.trim()||/^[=+@-]|["\u0000-\u001f]/.test(x))throw new SheetError('cell',line,key)
  if(key==='void'){
    if(!['0','1'].includes(x))throw new SheetError('void',line,key)
    return x==='1'
  }
  if(['due','capacity','fee','seat','amount'].includes(key)){
    if(!/^(0|[1-9][0-9]{0,9})$/.test(x))throw new SheetError('number',line,key)
    return Number(x)
  }
  if(enums[key]){
    for(const [a,b] of Object.entries(enums[key]))if(x===a||x===b)return a
    throw new SheetError('choice',line,key)
  }
  return x
}
export function appendSheets(doc,text){
  if(typeof text!=='string'||text.length>1024*1024)throw new SheetError('size')
  const lines=text.replace(/^\uFEFF/,'').split(/\r?\n/)
  if(lines.length>2500)throw new SheetError('size')
  const add=Object.fromEntries(types.map(k=>[k,[]]))
  let key=null,count=0
  for(const [i,line] of lines.entries()){
    if(!line){key=null;continue}
    const name=types.find(k=>header(k)===line)
    if(name){key=name;continue}
    if(!key)throw new SheetError('header',i+1)
    const values=line.split('\t'),names=fieldsFor(key)
    if(names.length!==values.length)throw new SheetError('columns',i+1)
    const row=Object.fromEntries(names.map((k,j)=>[k,convert(values[j],k,i+1)]))
    add[key].push({row,line:i+1})
    count++
  }
  if(!count)throw new SheetError('empty')
  const next=structuredClone(validate(doc))
  // Apply linked tables in dependency order. Validate each full batch once.
  for(const type of types){
    const start=next[type].length
    next[type].push(...add[type].map(a=>a.row))
    try{validate(next)}catch(err){
      // Find the first bad row without echoing cell values.
      let lo=0,hi=add[type].length
      while(lo+1<hi){
        const mid=(lo+hi)>>1
        try{validate({...next,[type]:next[type].slice(0,start+mid)});lo=mid}
        catch{hi=mid}
      }
      throw new SheetError('invalid',add[type][hi-1]?.line,type)
    }
  }
  return {next,count,added:types.map(k=>add[k].length)}
}
