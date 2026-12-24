import {join} from 'node:path'
import {randomUUID} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import {writeFileSync,readdirSync,readFileSync,mkdirSync,existsSync,renameSync} from 'node:fs'
import {setTimeout as delay} from 'node:timers/promises'
import assert from 'node:assert/strict'
const home=process.env.LOCALAPPDATA
const root=join(home,'OpenClawCLI')
const node=process.env.OPENCLAW_NODE||process.execPath
const cli=process.env.OPENCLAW_ENTRY||join(root,'npm/node_modules/openclaw/openclaw.mjs')
const inbox=join(home,'Bellkeeper/HaejuOpenClawPractice/openclaw-inbox')
const sessionKey='agent:main:haeju-check-'+randomUUID()
const payload='Haeju, register Lina Yu and Jae Ko, reserve two lanterns, record ₩200,000 cash and issue a receipt.'
const started=Date.now()
function call(method,params){
 const r=spawnSync(node,[cli,'gateway','call',method,'--json','--timeout','35000','--params',JSON.stringify(params)],{windowsHide:true,encoding:'utf8',timeout:55000})
 if(r.status!==0)throw Error('Local OpenClaw request failed. Check OPENCLAW_ENTRY and gateway availability.')
 return JSON.parse(r.stdout)
}
const submitted=call('chat.send',{sessionKey,message:payload,idempotencyKey:randomUUID(),deliver:false})
console.log('OpenClaw local message accepted',submitted.status)
for(let attempt=0;attempt<65;attempt++){
 if(existsSync(inbox)){
   for(const name of readdirSync(inbox).filter(n=>n.endsWith('.json'))){
    let row
    try{row=JSON.parse(readFileSync(join(inbox,name)))}catch{continue}
    if(row.created<started||!/^register Lina Yu and Jae Ko,/i.test(row.instruction))continue
    const target=join(process.cwd(),'.secretary','direct-check')
    mkdirSync(target,{recursive:true})
    renameSync(join(inbox,name),join(target,'received.json'))
    console.log('Real OpenClaw Gateway queued the exact synthetic instruction.',row.id.slice(0,8));process.exit(0)
   }
 }
 await delay(400)
}
const history=call('chat.history',{sessionKey,limit:8})
for(const m of history.messages||[])console.log(m.role,m.stopReason,JSON.stringify(m.content).includes('haeju_intake'),JSON.stringify(m.content).includes('Sent to Haeju'))
throw Error('No synthetic instruction arrived in the local inbox')
