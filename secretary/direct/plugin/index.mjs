import {mkdirSync,writeFileSync,linkSync,unlinkSync,lstatSync,readdirSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {homedir} from 'node:os'
import {randomUUID,createHash} from 'node:crypto'
import {parse} from './commands.mjs'

const noun=/(?:haeju|keumkang(?: desk)?|kumgang|해주|금강)/i
const lead=new RegExp('^(?:(?:please|hey) )?'+noun.source+'(?:[,:， ]+|$)','i')
const tail=new RegExp(' (?:in|into|to|on) '+noun.source+'[.!?]?$','i')
const prefix=/^(?:(?:can|would|could) you )?(?:please )?(?:register|add|enroll|reserve|book|record|settle|sign up|log|pay)\s/i
function owner(channel,sender,cfg){
 const id=String(sender||'').replace(/^(?:telegram|tg):/,'')
 const allowed=cfg?.commands?.ownerAllowFrom
 return channel==='telegram'&&/^[1-9][0-9]{3,17}$/.test(id)&&Array.isArray(allowed)&&allowed.some(x=>x==='telegram:'+id||x==='tg:'+id)
}
function normalize(s){
 return s.replace(lead,'').replace(tail,'').trim().replace(/^please /i,'')
  .replace(/^(?:register|add) (?:a )?(?:new )?member (?:named )?/i,'Register ')
  .replace(/^([가-힣]{2,10})\s*(?:신도\s*)?등록(?:해\s*줘|해\s*주세요)?[.!]?$/,'Register $1')
}
const result=text=>({handled:true,text})
const help='Give Haeju a name and a task. Try “Haeju, register Hana Lee and Jun Park, reserve two lanterns, record ₩200,000 cash and issue a receipt.” Only the desktop can approve.'
const queued=id=>result('Sent to Haeju · '+id.slice(0,8)+'. Open Haeju - OpenClaw on this PC to review. No ledger changes until you approve.')
export function route(raw,source,folder){
 if(typeof raw!=='string'||raw.length>400)return
 const line=raw.trim()
 const explicit=lead.test(line)||tail.test(line)
 const instruction=normalize(line)
 if(!explicit&&!prefix.test(instruction))return
 if(!instruction||instruction.length>350||/[\x00-\x1f]/.test(instruction))return explicit?result(help):undefined
 let task
 try{task=parse(instruction)}catch{return explicit?result(help):undefined}
 // Ordinary conversations, questions and generic "add" messages stay in OpenClaw.
 if(!explicit&&task.kind!=='reserve'&&task.kind!=='settle'&&
   !(task.kind==='donate'&&/₩|won|KRW|donation/i.test(line))&&
   !(task.kind==='register'&&/^(?:register|enroll) (?:a |new )?member /i.test(line)))return
 if(task.ask)return result('Please include both names and resend the whole request. No record was created.')
 if(!task.kind&&!task.view)return result(help)
 const dir=folder||join(process.env.LOCALAPPDATA||join(homedir(),'AppData','Local'),'Bellkeeper','HaejuOpenClawPractice','openclaw-inbox')
 try{
   mkdirSync(dir,{recursive:true,mode:0o700})
   if(!lstatSync(dir).isDirectory())throw Error()
   const hash=str=>createHash('sha256').update(str).digest('hex').slice(0,32)
   const id=source?hash(source):randomUUID().replaceAll('-','')
   const now=Date.now()
   const files=readdirSync(dir).filter(n=>/^[a-f0-9]{32}\.(json|working)$/.test(n))
   let count=0
   for(const name of files){
     try{
       const f=join(dir,name),stat=lstatSync(f)
       if(!stat.isFile()||stat.size>4096)continue
       if(now-stat.mtimeMs>3600000){unlinkSync(f);continue}
       count++
       const old=JSON.parse(readFileSync(f,'utf8'))
       if(old.id===id||old.instruction===instruction&&now-old.created<60000)return queued(old.id)
     }catch{}
   }
   if(count>=24)return result('Haeju has 24 open requests. Review them before sending more.')
   const temp=join(dir,randomUUID()+'.tmp')
   writeFileSync(temp,JSON.stringify({instruction,id,created:now}),{flag:'wx',mode:0o600})
   try{linkSync(temp,join(dir,id+'.json'))}finally{unlinkSync(temp)}
   return queued(id)
 }catch{return result('Could not queue this request. Open Haeju - OpenClaw and check the local inbox.')}
}
function local(channel){return ['webchat','openclaw-control-ui'].includes(channel)}
export default {
 id:'haeju-desk',name:'Haeju Desk',
 register(api){
   const cfg=api.config
   api.on('before_dispatch',(ev,ctx)=>{
     const channel=ctx.channelId||ev.channel
     const sender=ctx.senderId||ev.senderId
     if(ev.isGroup||ev.replyToIsQuote||/:(?:group|channel):/.test(ctx.sessionKey||''))return
     if(!local(channel)&&!owner(channel,sender,cfg))return
     const key=ctx.messageId||ev.messageId
     return route(ev.content,key?[channel,ctx.accountId,sender,key].join('|'):null)
   })
   api.registerTool(ctx=>{
     const c=ctx.messageChannel
     if(/:(?:channel|group):/.test(ctx.sessionKey||''))return null
     if(!local(c)&&!owner(c,ctx.requesterSenderId,ctx.getRuntimeConfig?.()||ctx.config||cfg)&&!(ctx.senderIsOwner===true&&!c))return null
     return {
       name:'haeju_intake',label:'Send request to Haeju',
       description:'For an explicit request to Haeju, Keumkang, Kumgang or the temple desk, queue one practice booking, cash gift, member registration or report. Never approve. Examples: Register Hana Lee and Jun Park, reserve two lanterns, record ₩200,000 cash and issue a receipt. Or: Record ₩30,000 cash for R000002. Or: Prepare the monthly financial report. Use only stated facts. Ask if a name, method or amount is ambiguous.',
       parameters:{type:'object',additionalProperties:false,required:['instruction'],properties:{instruction:{type:'string',maxLength:350}}},
       execute:async(callId,args)=>{
         const answer=route('Haeju, '+String(args?.instruction||''),ctx.runId&&callId?ctx.runId+'|'+callId:null)
         return {content:[{type:'text',text:answer?.text||help}],details:{queued:!!answer?.text.startsWith('Sent to Haeju')}}
       }
     }
   },{names:['haeju_intake']})
 }
}
