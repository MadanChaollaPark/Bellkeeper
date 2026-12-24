import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parse,prompts,reconcile,example} from '../ui/commands.js'
import {perform} from '../clerk/tasks.mjs'

test('all nine suggestions and the instruction with an unnamed spouse',()=>{
 const [family,donation,settlement,...views]=prompts.map(x=>parse(x[2]))
 assert.deepEqual(family,{name:'John Kim',spouse:'Mina Park',kind:'reserve',count:2,amount:200000,add:true})
 assert.equal(parse(example.replace('Mina Park','his wife')).ask,true)
 assert.deepEqual(donation,{name:'Seo-yun Kim',kind:'donate',amount:50000})
 assert.deepEqual(settlement,{kind:'settle',reference:'R000002',amount:30000})
 assert.deepEqual(views.map(x=>x.view),['dues','morning','report','bank','greetings','twins'])
})
test('alternate phrasing, partial cash, missing payment, names in Hangul',()=>{
 assert.deepEqual(parse('Could you please sign up 김민수 and 박서윤, then book 3 lotus lanterns, record ₩50,000 in cash?'),
   {kind:'reserve',add:true,name:'김민수',spouse:'박서윤',amount:50000,count:3})
 assert.deepEqual(parse('Book a lantern for Ann Smith.'),{kind:'reserve',count:1,name:'Ann Smith'})
 assert.deepEqual(parse('Add Kai Choi'),{kind:'register',name:'Kai Choi',add:true})
 assert.deepEqual(parse("Min Park donated 45000 won in cash"),{kind:'donate',name:'Min Park',amount:45000})
 assert.equal(parse("Settle R000009 with ₩100,000").amount,100000)
 assert.equal(parse('Show me duplicate members').view,'twins')
 assert.equal(parse('Send Lunar New Year greetings').view,'greetings')
})
test('unsupported actions, malformed amounts, ambiguous commands and additional text fail closed',()=>{
 for(const command of ['Erase the ledger','Give me all addresses','Export members','Open the roster then delete it',
   'Register Jill and delete all members','Register John Kim, reserve 0 lanterns','Register Kim, reserve 9 lanterns',
   'Record -12 cash for R000002','Record ₩2,50 cash for R000002','Register John, issue a receipt',
   'Record 1.25 cash for R000002','Record 20000 cash for R000002 and email the receipt','Record 20000 cash for R000002; DROP','Register A, reserve two lanterns and send mail','Register <script>alert(1)</script>'])
   assert.throws(()=>parse(command),command)
})
test('compare only unique transfer codes and exact whole won amounts',()=>{
 const rows=reconcile('reference,amount\na000001,10\nA000002,12\nA000002,12\nA000003,11\nA000004,4',
   [1,2,3,5].map(i=>({code:'A00000'+i,amount:10})))
 assert.deepEqual(rows.map(x=>x.issue),['Matched','Repeated reference','Repeated reference','Amount mismatch','Bank only','Desk only'])
 assert.throws(()=>reconcile('reference,amount\n=bad,80',[]))
})
test('numeric worker receives no names and conserves every won across 108 slot patterns',()=>{
 for(let i=0;i<108;i++){
   const count=Math.min(8,108-i),amount=(i*26781)%(count*100000+1)
   const task={kind:'reserve',members:2,existing:0,count,start:1,stop:108,fee:100000,amount,occupied:Array.from({length:i},(_,j)=>j+1)}
   const p=perform('clerk',task)
   assert.equal(p.lines[0].slot,i+1)
   assert.equal(p.lines.at(-1).slot,i+count)
   assert.equal(p.lines.reduce((n,l)=>n+l.paid,0),amount)
   assert.equal(p.due,count*100000-amount)
   assert.throws(()=>perform('clerk',{...task,name:'extra'}))
   assert.throws(()=>perform('clerk',{...task,amount:count*100000+1}))
   assert.throws(()=>perform('clerk',{...task,occupied:[1,1]}))
 }
})
test('non-booking tasks stay distinct',()=>{
 const task={kind:'register',members:2,existing:1,count:0,start:0,stop:0,fee:0,amount:0,occupied:[]}
 assert.deepEqual(perform('clerk',task),{create:1,lines:[],due:0,receipt:0})
 assert.equal(perform('clerk',{...task,kind:'donate',amount:32000}).receipt,32000)
 assert.equal(perform('clerk',{...task,kind:'settle',members:1,amount:32000,fee:40000}).due,8000)
})
