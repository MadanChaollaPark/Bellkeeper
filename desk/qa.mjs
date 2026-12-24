// Optional smoke test. Supply an installed Chrome / Chromium executable.
// Uses only a temporary profile, the sample fixtures and a fresh local bridge run.
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { spawn } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { bridge } from '../bridge/backend.mjs'
import { bundle } from './bundle.mjs'

const browser = process.argv[2]
if (!browser) throw Error('Pass an absolute path to Chrome or Chromium')
const temp = await mkdtemp(join(tmpdir(), 'bellkeeper-qa-'))
const profile = join(temp, 'profile')
const run = join(temp, 'run')
const page = new URL('index.html', import.meta.url)
const html = await readFile(page, 'utf8')
assert.doesNotMatch(html, /TX-1000|가상신도|Ignore all previous/i)
let chrome, socket
try {
  bridge('prepare',run,'local')
  const result = bridge('run',run,'local')
  const verified = bridge('verify',run,'local')
  const sample = bundle(JSON.parse(await readFile(join(run,'input.json'),'utf8')),result,verified)
  const example = join(temp,'bundle.json')
  await writeFile(example, JSON.stringify(sample))
  chrome = spawn(browser, ['--headless=new', '--disable-background-networking', '--disable-sync', '--disable-extensions',
    '--no-first-run', '--disable-default-apps', '--no-default-browser-check', '--remote-debugging-port=0',
    '--user-data-dir='+profile, 'about:blank'], {stdio:'ignore',windowsHide:true})
  let port
  for(let n=0; n<100 && !port; n++){
    await delay(100)
    port=(await readFile(join(profile,'DevToolsActivePort'),'utf8').catch(()=>'' )).trim().split(/\s+/)[0]
  }
  assert.ok(port,'Chrome did not start')
  const targets = await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()
  socket = new WebSocket(targets.find(x=>x.type==='page').webSocketDebuggerUrl)
  let serial=0
  const pending=new Map(), errors=[]
  socket.onmessage=event=>{
    const {id,result,error,method,params}=JSON.parse(event.data)
    if(pending.has(id)) {
      const {resolve,reject}=pending.get(id)
      pending.delete(id)
      if(error) reject(Error(error.message))
      else resolve(result)
    }
    if(method==='Runtime.exceptionThrown') errors.push(params.exceptionDetails.exception?.description)
    if(method==='Network.requestWillBeSent' && /^https?:/.test(params.request.url)) errors.push('Network request')
  }
  await once(socket,'open')
  const send=(method,params={})=>new Promise((resolve,reject)=>{
    pending.set(++serial,{resolve,reject})
    socket.send(JSON.stringify({method,id:serial,params}))
  })
  const evaluate=async expression=>{
    const {result,exceptionDetails}=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})
    if(exceptionDetails) throw Error(exceptionDetails.exception?.description)
    return result.value
  }
  const click=act=>evaluate(`document.querySelector('[data-act="${act}"]').click()`)
  const key=k=>evaluate(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'${k}'}))`)
  const screenshot=async name=>{
    if(process.argv[3]){
      const {data}=await send('Page.captureScreenshot',{captureBeyondViewport:true})
      await writeFile(resolve(process.argv[3],name+'.png'),Buffer.from(data,'base64'))
    }
  }
  await send('Runtime.enable')
  await send('Network.enable')
  await send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:temp})
  await send('Page.navigate',{url:page.href})
  await delay(500)
  assert.deepEqual(errors,[])
  assert.equal(await evaluate('document.querySelectorAll("[data-row]").length'),sample.report.summary.reviewCount)
  for(const width of [1440,1280,1024,921,768,620,390,320]){
    await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false})
    await delay(70)
    if([1440,1024,390].includes(width)) await screenshot('desk-'+width)
    for(let i=0;i<2;i++){
      const overflow=await evaluate(`[document.body,...document.querySelectorAll('.metrics,.register,.cases,#detail,.entries,.legend,.wrap')].filter(el=>el.scrollWidth>el.clientWidth+2).map(el=>[el.tagName,el.className,el.scrollWidth,el.clientWidth])`)
      if(overflow.length) errors.push({width,i,overflow})
      await click('lang')
    }
  }
  await key('j')
  await key('f')
  await key('k')
  await click('checked')
  await click('export')
  await click('download')
  await delay(600)
  const csv = (await readdir(temp)).find(name=>name.endsWith('.csv'))
  assert.ok(csv)
  const output = await readFile(join(temp,csv),'utf8')
  assert.match(output,/"E001","Reviewed"/)
  assert.match(output,/"E002","Flagged"/)
  await click('match')
  assert.equal(await evaluate('document.querySelectorAll("[data-row]").length'),sample.report.summary.matchedCount)
  await click('review')
  await key('/')
  await evaluate(`document.querySelector('#query').value='B009';document.querySelector('#query').dispatchEvent(new Event('input'))`)
  assert.equal(await evaluate('document.querySelectorAll("[data-row]").length'),1)
  await key('Escape')
  await send('Page.reload')
  await delay(500)
  const {root} = await send('DOM.getDocument')
  const {nodeId} = await send('DOM.querySelector',{nodeId:root.nodeId,selector:'#file'})
  await send('DOM.setFileInputFiles',{nodeId,files:[example]})
  await delay(500)
  assert.equal(await evaluate('document.querySelector("#modal code")?.innerText'),verified.reportHash)
  await click('close')
  sample.report.summary.bankTotal++
  assert.equal(await evaluate('Bellkeeper.loadBundle('+JSON.stringify(sample)+').then(()=>false,()=>true)'),true)
  await key('e')
  assert.equal(await evaluate('document.querySelector("#modal code")?.innerText'),verified.reportHash)
  await click('sample')
  assert.deepEqual(errors,[])
  console.log('PASS: desktop and mobile, EN/KO, review, search, export, local bundle, tamper rejection')
} finally {
  if(socket?.readyState===WebSocket.OPEN) {
    socket.send(JSON.stringify({id:9999,method:'Browser.close'}))
    await Promise.race([once(socket,'close'),delay(1500)])
  }
  socket?.close()
  if(chrome && chrome.exitCode===null) await Promise.race([once(chrome,'exit'),delay(3500)])
  if(chrome && chrome.exitCode===null && chrome.signalCode===null) chrome.kill()
  await rm(temp,{recursive:true,force:true,maxRetries:8,retryDelay:300})
}
