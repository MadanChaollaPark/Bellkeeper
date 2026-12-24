import {lunarLookup} from './calendar.mjs'
import {officeJob} from './host.mjs'
const id={type:'string',pattern:'^[a-f0-9]{16}$'}
const permit={type:'string',pattern:'^[a-f0-9]{64}$'}
function tool(name,description,key,spec,action){
  return {
    name,label:description,description,
    parameters:{type:'object',properties:{[key]:spec},required:[key],additionalProperties:false},
    async execute(_id,params){
      const value=params?.[key]
      const valid=typeof value==='string'&&Object.keys(params).length===1&&new RegExp(spec.pattern).test(value)
      const details=valid?await officeJob(action,value):{error:'Expected a single valid '+key+'.'}
      return {content:[{type:'text',text:JSON.stringify(details)}],details,isError:!!details.error||details.phase==='held'}
    }
  }
}
export const dispatch=tool('bellkeeper_office','Use one operator permission for four protected office workers. Never retry or approve.','permit',permit,'dispatch')
function issue(details){
  return {content:[{type:'text',text:JSON.stringify(details)}],details,isError:!!details.error||details.phase==='held'}
}
const checked=tool('bellkeeper_office_brief','Check synthetic office counts. Set language for the next steps in English or Korean.','id',id,'brief')
export const brief={
  ...checked,
  parameters:{...checked.parameters,properties:{id,language:{type:'string',enum:['en','ko']}}},
  async execute(call,params){
    if(!params||typeof params!=='object'||!Object.hasOwn(params,'id')||
      Object.keys(params).some(k=>!['id','language'].includes(k))||
      Object.hasOwn(params,'language')&&!['en','ko'].includes(params.language)){
      return issue({error:'Use one synthetic ID and optional en or ko.'})
    }
    const result=await checked.execute(call,{id:params.id})
    if(result.isError||!params.language||!result.details.summary)return result
    const {id:run,phase,summary,workers,denials}=result.details
    const {calendarClashes,serviceHolds,balances,suppressed,drafts,birthdays}=summary
    const lines=params.language==='ko'?[
      `종무소 인계 · 모의 자료 · ${run} · ${phase}`,
      `시간 중복 ${calendarClashes}건을 먼저 확인하세요.`,
      `접수 보류 ${serviceHolds}건의 등번호, 정원과 축원문을 확인하세요.`,
      `잔액 확인 ${balances}건이 있습니다. 초과 납부는 별도로 검토하세요.`,
      `안내 초안 ${drafts}건, 제외 ${suppressed}건입니다. 수신 동의를 다시 확인하세요.`,
      `예정된 생일 ${birthdays}건을 신도 명부에서 확인하세요.`,
      `OpenShell 작업 ${workers}개 완료 · 접근 ${denials}건 거부. 발송과 장부 반영은 없습니다.`
    ]:[
      `Temple office · synthetic · ${run} · ${phase}`,
      `Start with calendar conflicts (${calendarClashes}).`,
      `Review ${serviceHolds} enrollment holds for prayer text, capacity or number conflicts.`,
      `Check ${balances} nonzero balances. Review overpayments separately.`,
      `Recheck consent for ${drafts} notice drafts and ${suppressed} withheld records.`,
      `Check ${birthdays} upcoming birthdays on the local roster.`,
      `${workers} OpenShell jobs completed, ${denials} operations denied. Nothing sent or posted.`
    ]
    return issue({id:run,phase,language:params.language,lines})
  }
}
export async function officeMessage(id,language='en'){
  const {details:r}=await brief.execute('office-chat',{id,language})
  return {text:r.lines?.join('\n')??(language==='ko'?'모의 자료 인계 내용을 확인할 수 없습니다.':'No verified sample briefing available.')}
}

export const calendar={
  name:'bellkeeper_calendar',label:'Korean calendar',
  description:'Convert one public calendar date offline. Use solar, lunar for regular months or leap for a leap month. No customer data.',
  parameters:{type:'object',required:['basis','date'],additionalProperties:false,properties:{
    basis:{type:'string',enum:['solar','lunar','leap']},date:{type:'string',pattern:'^[0-9]{4}-[0-9]{2}-[0-9]{2}$'}
  }},
  async execute(_id,p){
    const answer=p&&Object.hasOwn(p,'basis')&&Object.hasOwn(p,'date')&&Object.keys(p).length===2&&lunarLookup(p.basis,p.date)
    return issue(answer||{error:'Check the date, leap-month setting and Gregorian range 2000–2050.'})
  }
}
export async function command(action,values){
  const args=Array.isArray(values)?values:[]
  if(action==='date'&&args.length===2)return (await calendar.execute('office-date',{basis:args[0],date:args[1]})).details
  if(action==='huddle'&&args.length>=1&&args.length<=2){
    const [id,language='en']=args
    return (await brief.execute('office-brief',{id,language})).details
  }
  if(action==='demo'||action==='compare'){
    const demo=action==='demo'
    if(args.length!==(demo?0:1))throw Error()
    const issued=await officeJob(demo?'sample':'queue',...args)
    if(issued.error)return issued
    const result=await dispatch.execute('office-start',{permit:issued.permit})
    if(result.isError)return result.details
    if(!demo)return result.details
    const report=await brief.execute('office-brief',{id:result.details.id})
    if(report.isError)return report.details
    const repeat=await dispatch.execute('office-reuse',{permit:issued.permit})
    if(!repeat.isError)throw Error()
    return {...report.details,reuseBlocked:true}
  }
  if(!['scan','queue','dispatch','cancel','list','prune','status','accept','reject','recover'].includes(action))throw Error()
  return officeJob(action,...args)
}
