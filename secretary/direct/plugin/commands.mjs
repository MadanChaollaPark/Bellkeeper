// Deliberately finite command language. The complete instruction must match.
// The raw prompt remains in the window. Ambiguity never grants capabilities.
const cash=String.raw`(?:₩|KRW\s*)?([1-9][0-9]{0,2}(?:,[0-9]{3})+|[1-9][0-9]{0,9})(?:\s*(?:won|KRW))?`
const name=String.raw`[\p{L}][\p{L}\p{M}'’ -]{0,59}?`
const count=String.raw`(a|one|two|three|four|five|six|seven|eight|[1-8])`
const gift=String.raw`(?:record|log|enter|receive|take)(?: (?:their|her|his|a|the))?(?: cash(?: donation| payment)?(?: of)?)? ${cash}(?: (?:in )?cash)?(?: donation| payment)?`
const qty=x=>({a:1,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8}[x.toLowerCase()]||Number(x))
const won=x=>Number(x.replaceAll(',',''))
export const example='Register John Kim and Mina Park, reserve two lanterns, record their ₩200,000 cash donation, and generate a receipt.'
export const prompts=[
  ['household','Family booking',example],
  ['donate','Cash donation','Record a ₩50,000 cash donation from Seo-yun Kim and issue a receipt.'],
  ['settle','Pay a balance','Record ₩30,000 cash for R000002 and issue a receipt.'],
  ['dues','Unpaid requests',"Who hasn’t paid this month?"],
  ['morning','Tomorrow’s ceremonies',"Prepare tomorrow’s ceremonies."],
  ['report','Monthly report','Prepare the monthly financial report.'],
  ['bank','Check deposits',"Reconcile today’s deposits."],
  ['greetings','Greeting drafts','Prepare Lunar New Year greetings.'],
  ['twins','Duplicate members','Find duplicate members.']
]
const reports=[
  ['dues',/^(?:who hasn't paid(?: this month)?|(?:show|list|find|draft) (?:this month's )?(?:unpaid requests|outstanding balances|unpaid balances|payment reminders))$/i],
  ['morning',/^(?:prepare|show|list) tomorrow's (?:ceremonies|schedule|appointments)$/i],
  ['report',/^(?:(?:prepare|generate|show) (?:the |a )?)?(?:this month's|monthly) (?:financial |finance |cash )?report$/i],
  ['bank',/^(?:reconcile|check|match) (?:today's |the )?(?:bank )?deposits$/i],
  ['greetings',/^(?:send|prepare|draft) (?:lunar )?new year greetings$/i],
  ['twins',/^(?:show|find|check) (?:possible )?duplicate members$/i]
]
const bad=()=>{throw Error('I need a complete supported command. Choose an example below, then edit the names, lantern count or whole won amount.')}
function people(value){
  const parts=value.split(/\s+(?:and|&)\s+/i)
  if(parts.length>2)bad()
  const relation=/^(?:(?:his|her|their) )?(?:wife|husband|spouse)(?: |$)/i
  const missing=!!parts[1]&&relation.test(parts[1])&&!parts[1].replace(relation,'')
  if(parts[1])parts[1]=parts[1].replace(relation,'')
  for(const text of parts.filter(Boolean)){
    if(!new RegExp('^'+name+'$','u').test(text)||/\b(delete|export|send|show|book|reserve|change|add|move|pay|post|issue|generate|record|ledger|grant|cash|donate|and|register|ignore|for|his|her|their|wife|husband|spouse|payment|all)\b/i.test(text))bad()
  }
  return {name:parts[0],...(parts[1]?{spouse:parts[1]}:{}),...(missing?{ask:true}:{})}
}
export function parse(raw){
  if(typeof raw!=='string'||raw.length>350)bad()
  let text=raw.trim().normalize('NFC').replace(/[’]/g,"'").replace(/\s+/g,' ')
    .replace(/^(?:could|can|would) you /i,'').replace(/^please /i,'').replace(/[.?!]$/,'')
    .replace(/^show me /i,'Show ').replace(/^I (?:have )?received /i,'Record ')
    .replace(/^sign up /i,'Register ').replace(/(?:,? (?:and )?then) (book|record|reserve|log|issue|generate) /gi,', $1 ')
    .replace(/\s+(?:and )?(?:print|write) out (?:the |a )?receipt$/i,' and issue a receipt')
  for(const [view,re] of reports)if(re.test(text))return {view}
  const receipt=/(?:,\s*(?:and )?| and )(?:generate|issue|make|print|create|give them) (?:a |the )?receipt$/i
  const needsReceipt=receipt.test(text)
  text=text.replace(receipt,'')
  const match=pattern=>text.match(new RegExp('^'+pattern+'$','iu'))
  let m=match(gift+' (?:for|on) (R[0-9]{6})')
  if(m)return {kind:'settle',amount:won(m[1]),reference:m[2].toUpperCase()}
  m=match(gift+' (?:from|by) ('+name+')')
  if(m)return {kind:'donate',amount:won(m[1]),...people(m[2])}
  m=match('('+name+') (?:gave|donated) '+cash+'(?: (?:in )?cash)?')
  if(m)return {kind:'donate',amount:won(m[2]),...people(m[1])}
  m=match('(?:pay|settle) (R[0-9]{6}) (?:with )?'+cash+'(?: (?:in )?cash)?')
  if(m)return {kind:'settle',reference:m[1].toUpperCase(),amount:won(m[2])}
  // Split clauses at a known verb only. A thousands separator is never a clause.
  const split=/(?:,\s*(?:and )?| and )(?=(?:book|reserve|record|log|enter|take|receive) )/i
  const clauses=text.split(split)
  const fields={}
  let first=clauses.shift()
  if(/^(?:register|add|enroll) /i.test(first)){
    Object.assign(fields,{add:true},people(first.replace(/^\w+ /,'')))
    first=clauses.shift()||''
  }
  const slot=first.match(new RegExp('^(?:reserve|book) '+count+' (?:lotus )?lanterns?(?: for (.+))?$','iu'))
  if(slot){
    if(!fields.name&&!slot[2]||fields.name&&slot[2])bad()
    if(slot[2])Object.assign(fields,people(slot[2]))
    fields.count=qty(slot[1])
    first=clauses.shift()||''
  }
  if(clauses.length||!fields.name)bad()
  if(first){
    m=first.match(new RegExp('^'+gift+'$','iu'))
    if(!m)bad()
    fields.amount=won(m[1])
  }else if(needsReceipt)throw Error('Enter the cash amount received before requesting a receipt.')
  return {...fields,kind:fields.count?'reserve':fields.amount?'donate':'register'}
}

// Exact matching only. Every occurrence of a duplicate reference needs review.
export function reconcile(text,ledger){
  const records=text.replace(/^\uFEFF/,'').trim().split(/\r?\n/)
  if(records.shift()?.trim().toLowerCase()!=='reference,amount'||!records.length||records.length>2000)
    throw Error('Use a CSV with the header reference,amount and 1–2,000 rows.')
  const input=records.map((line,i)=>{
    const parsed=/^([A-Za-z0-9-]{1,40})\s*,\s*([1-9][0-9]{0,11})$/.exec(line.trim())
    if(!parsed)throw Error('Check line '+(i+2)+'. Use a reference and a whole won amount without commas.')
    return {code:parsed[1].toUpperCase(),amount:Number(parsed[2])}
  })
  const count=new Map(),byCode=new Map(ledger.map(r=>[r.code,r]))
  for(const r of input)count.set(r.code,(count.get(r.code)||0)+1)
  const rows=input.map(({code,amount})=>{
    const entry=byCode.get(code)
    const issue=count.get(code)>1?'Repeated reference':!entry?'Bank only':entry.amount!==amount?'Amount mismatch':'Matched'
    return {code,bank:amount,book:entry?.amount,issue}
  })
  for(const r of ledger)if(!count.has(r.code))rows.push({code:r.code,book:r.amount,issue:'Desk only'})
  return rows
}
