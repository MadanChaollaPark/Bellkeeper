import {join,resolve} from 'node:path'
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {launchDesk} from '../../Keumkang-Desk/Tests/fixture.mjs'
import {pathToFileURL} from 'node:url'
const {chromium}=await import(process.env.PLAYWRIGHT?pathToFileURL(resolve(process.env.PLAYWRIGHT)).href:'playwright-core')
import assert from 'node:assert/strict'
import {route} from './plugin/index.mjs'
const base=resolve(import.meta.dirname,'../../.secretary')
process.env.DESK_TEST_ROOT=base
const exe=process.env.EXE||readFileSync(join(base,'direct.txt'),'utf8').trim()
const desk=await launchDesk({exe})
let browser
try{
 const inbox=join(desk.folder,'openclaw-inbox')
 mkdirSync(inbox,{recursive:true})
 const before=await desk.state()
 if(process.env.LOCAL_TEST)route('Haeju, register Lina Yu and Jae Ko, reserve two lanterns, record ₩200,000 cash and issue a receipt.',null,inbox)
 else{
  const row=JSON.parse(readFileSync(join(base,'direct-check/received.json')))
  assert.match(row.instruction,/^register Lina Yu and Jae Ko,/i)
  assert.match(row.id,/^[a-f0-9]{32}$/)
  writeFileSync(join(inbox,row.id+'.json'),JSON.stringify(row),{flag:'wx'})
 }
 browser=await chromium.launch({channel:'msedge',headless:true})
 const page=await browser.newPage({viewport:{width:1440,height:960}})
 page.on('pageerror',e=>console.log(e.message))
 await page.goto(desk.url.href)
 await page.locator('#incoming').filter({hasText:'From OpenClaw'}).waitFor({timeout:12000})
 console.log('Haeju read the request without typing or clicking.')
 await page.locator('#confirm,#error:not([hidden])').first().waitFor({timeout:305000})
 if(!await page.locator('#confirm').count())throw Error(await page.locator('#error').innerText())
 assert.match(await page.locator('#answer').innerText(),/Lina Yu/)
 assert.equal((await desk.state()).version,before.version)
 await page.locator('#confirm').check()
 await page.locator('[data-act=approve]').click()
 await page.locator('.receipt').waitFor()
 const after=await desk.state()
 assert.equal(after.version-before.version,7)
 assert.equal(after.rows.find(r=>r.kind==='receipt').amount,200000)
 await page.locator('#incoming').filter({hasText:'Saved in Haeju'}).waitFor({timeout:7000})
 console.log('Approved once in temporary Haeju book. 7 records incl. ₩200,000 receipt verified.')
}finally{await browser?.close();await desk.stop()}
