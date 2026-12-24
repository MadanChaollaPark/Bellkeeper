import {decode as officeDoc,giftCsv} from '../office/model.mjs'
// Trusted local preparation. File names are fixed and cell contents never enter diagnostics.
import { hash } from 'node:crypto'
import { lstatSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { minimize, reconcile } from '../core/index.mjs'
import { addWon,isDate,rowId } from '../core/schema.mjs'
import { toLedgerCsv } from '../adapter/import.mjs'

export class ImportIssue extends Error {}
const expect=(ok,issue)=>{if(!ok)throw new ImportIssue(issue)}
export const formats=['strict','exchange','tabs','korean-legacy','grid','grid-linked','office']
const sha=bytes=>hash('sha256',bytes)
const cap=4096
const MaxFile=16*1024**2
function get(dir,name) {
  const file=join(dir,name)
  try{
    const info=lstatSync(file)
    expect(info.isFile() && info.nlink===1 && info.size<=MaxFile,name+' must be a regular file up to 16 MiB.')
    return readFileSync(file)
  }catch(err){
    if(err instanceof ImportIssue)throw err
    throw new ImportIssue('Cannot read '+name+' from the private inbox.')
  }
}
function decode(bytes,legacy,side){
  try{
    const s=new TextDecoder(legacy?'euc-kr':'utf-8',{fatal:true}).decode(bytes)
    if(/[\0\uFFFD]/u.test(s)) throw Error()
    return s
  }catch{throw new ImportIssue(side+' encoding error. Check the selected file format.')}
}

// Parse logical records, including commas and CR/LF inside quoted memo cells.
function* records(s,sep,side){
  let p=0,record=0
  while(p<s.length){
    const where=side+' record '+(++record)
    expect(record<=cap+1,'Too many records for a protected batch.')
    const cells=[]
    for(;;){
      expect(cells.length<5,where+' has more than five columns.')
      let value=''
      if(s[p]==='"'){
        p++
        for(;;){
          const end=s.indexOf('"',p)
          expect(end>=0,where+' has an unclosed quote.')
          value+=s.slice(p,end);p=end+1
          if(s[p]!=='"')break
          p++;value+='"'
        }
      }else{
        const start=p
        while(p<s.length&&s[p]!==sep&&!/["\r\n]/.test(s[p]))p++
        value=s.slice(start,p)
      }
      cells.push(value)
      if(p===s.length)break
      const c=s[p++]
      if(c===sep)continue
      expect(c==='\r'||c==='\n',where+' has invalid quoting.')
      if(c==='\r'&&s[p]==='\n')p++
      break
    }
    yield cells
  }
}

function dateOf(s,id){
  const compact=/^(\d{4})(\d{2})(\d{2})$/.exec(s)
  const parts=/^(\d{4})([-./])(\d{1,2})\2(\d{1,2})$/.exec(s)
  const date=compact?compact.slice(1).join('-'):parts?[parts[1],parts[3].padStart(2,'0'),parts[4].padStart(2,'0')].join('-'):''
  expect(isDate(date),id+' needs a valid year-first date.')
  return date
}
function amountOf(s,id) {
  const amount=s.trim()
  expect(/^(?:₩[ ]?)?(?:[1-9]\d*|[1-9]\d{0,2}(?:,\d{3})+)(?:[ ]?원)?$/.test(amount) && !(amount.startsWith('₩')&&amount.endsWith('원')),id+' needs a positive whole KRW amount.')
  return Number(amount.replace(/[₩원 ,]/g,''))
}

export function exchange(bank,ledger,sep=',') {
  const tokens=new Map()
  const output={bank:[],ledger:[],quarantinedNotes:0}
  for (const side of ['bank','ledger']) {
    const local=side==='bank'?['거래일자','입금액','거래번호','입금자명','메모']:['기장일자','금액','거래번호','신도명','비고']
    const en=['date','amount','reference','name','memo']
    const recordsForSide=records(side==='bank'?bank:ledger,sep,side)
    const header=recordsForSide.next().value?.map(k=>k.trim().toLowerCase())??[]
    const labels=header.includes('date')?en:local
    expect(new Set(header).size===header.length && header.every(k=>labels.includes(k)) &&
      labels.slice(0,2).every(k=>header.includes(k)),side+' headings must include date and amount with no duplicate or unknown columns.')
    const order=labels.map(k=>header.indexOf(k))
    const rows=output[side]
    let sum=0
    for(const row of recordsForSide){
      const id=rowId(side==='bank'?'B':'L',rows.length+1)
      expect(row.length===header.length,id+' has the wrong column count.')
      const [when,won,code,,note]=order.map(n=>row[n]??'')
      const date=dateOf(when.trim(),id)
      const amount=amountOf(won,id)
      try{sum=addWon(sum,amount)}catch{throw new ImportIssue(id+' exceeds the exact whole-won limit.')}
      let ref=''
      if(code.trim()){
        // Keep case, punctuation and leading zeros significant. No guessed normalization.
        expect(/^(?=.*[1-9])[A-Za-z0-9][A-Za-z0-9._-]{3,47}$/.test(code),id+' needs a distinct transfer reference or a blank cell.')
        if(!tokens.has(code)) tokens.set(code,'R'+String(tokens.size+1).padStart(6,'0'))
        ref=tokens.get(code)
      }
      if(note.trim())output.quarantinedNotes++
      rows.push({id,date,amount,ref})
    }
  }
  return output
}

export function scan(dir,format='strict'){
  expect(formats.includes(format),'Choose '+formats.join(', ')+'.')
  expect(lstatSync(dir,{throwIfNoEntry:false})?.isDirectory(),'Create a private inbox directory first.')
  const grid=format==='grid'||format==='grid-linked'
  const suffix=format==='tabs'?'.tsv':'.csv'
  const sources=[get(dir,'bank'+suffix),get(dir,format==='office'?'office.json':grid?'ledger.tsv':'ledger'+suffix)]
  if(format==='grid-linked')sources.push(get(dir,'crosswalk.tsv'))
  const legacy=format==='korean-legacy'
  const bank=decode(sources[0],legacy,'Bank')
  let input
  try {
    if(format==='office'){
      expect(sources[1].length<=2*1024**2,'Office snapshot exceeds 2 MiB.')
      input=minimize(bank,giftCsv(officeDoc(decode(sources[1],false,'Office'))))
    }
    else if(grid) input=minimize(bank,toLedgerCsv(sources[1],sources[2]))
    else {
      const ledger=decode(sources[1],legacy,'Ledger')
      input=format==='strict'?minimize(bank,ledger):exchange(bank,ledger,format==='tabs'?'\t':',')
    }
  } catch(e){
    if(e instanceof ImportIssue)throw e
    // The strict parser and desktop adapter use fixed diagnostics. Forward only known safe patterns.
    const m=String(e.message).match(/^([BL]\d{3,6}) (invalid date|invalid KRW amount|invalid transaction reference)$/)
    throw new ImportIssue(m?m[0]:format==='office'?'Check office.json and the strict bank file.':grid?'Invalid grid, bank file or crosswalk. Check headings, dates and selection digest.':'Check the five Korean headings, quoting and whole-won amounts in both CSV files.')
  }
  const count=input.bank.length+input.ledger.length
  expect(count>0,'Both files are empty. No comparison was started.')
  expect(count<=cap,'Split the batch into independent periods. The limit is 4,096 rows combined.')
  const result=reconcile(input)
  expect(Buffer.byteLength(JSON.stringify(result))<=512*1024,'Review output exceeds 512 KiB. Use a smaller independent period.')
  const stats=rows=>({rows:rows.length,withoutReference:rows.filter(x=>!x.ref).length})
  const fingerprint=sha(JSON.stringify([format,...sources.map(sha)]))
  const summary={format,fingerprint,bank:stats(input.bank),ledger:stats(input.ledger),
    quarantinedNotes:input.quarantinedNotes,oneSided:!input.bank.length||!input.ledger.length}
  return {input,summary}
}
