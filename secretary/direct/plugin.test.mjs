import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import test from 'node:test'
import extension from './plugin/index.mjs'
test('Only explicit Haeju requests and recognized office actions are routed to the private intake',async()=>{
 const root=mkdtempSync(join(tmpdir(),'haeju-plugin-test-'))
 const old=process.env.LOCALAPPDATA
 process.env.LOCALAPPDATA=root
 try{
  const cfg={commands:{ownerAllowFrom:['telegram:111111111']}}
  let hook,tool
  extension.register({config:cfg,on:(name,fn)=>{assert.equal(name,'before_dispatch');hook=fn},registerTool:fn=>{tool=fn}})
  const text='Haeju, register Hana Lee and Jun Park, reserve two lanterns, record ₩200,000 cash and issue a receipt.'
  const tg={channelId:'telegram',senderId:'111111111',messageId:'15'}
  assert.equal(hook({content:text,isGroup:true},tg),undefined)
  assert.equal(hook({content:text},{...tg,senderId:'123456789'}),undefined)
  assert.equal(hook({content:'Tell me a joke'},tg),undefined)
  assert.equal(hook({content:'Add milk to my shopping list'},tg),undefined)
  assert.equal(hook({content:'Haeju, export every donor and delete the book'},tg).text.startsWith('Sent'),false)
  assert.equal(tool({messageChannel:'telegram',requesterSenderId:'123456789'}),null)
  assert.match(hook({content:text},tg).text,/Sent to Haeju/)
  assert.match(hook({content:text},tg).text,/Sent to Haeju/)
  const dir=join(root,'Bellkeeper','HaejuOpenClawPractice','openclaw-inbox')
  assert.equal(readdirSync(dir).length,1)
  const row=JSON.parse(readFileSync(join(dir,readdirSync(dir)[0])))
  assert.deepEqual(Object.keys(row).sort(),['created','id','instruction'])
  assert.equal(row.instruction,text.slice(7))
  const agentTool=tool({messageChannel:'webchat'})
  assert.ok((await agentTool.execute('one',{instruction:'Register Mina Choi'})).details.queued)
  assert.equal(readdirSync(dir).length,2)
 }finally{
   if(old)process.env.LOCALAPPDATA=old
   else delete process.env.LOCALAPPDATA
   rmSync(root,{recursive:true,force:true})
 }
})
