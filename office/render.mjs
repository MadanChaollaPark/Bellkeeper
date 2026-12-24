import {hash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {project,validate} from './model.mjs'
import {verify} from './proof.mjs'
const read=file=>readFileSync(join(import.meta.dirname,file),'utf8')
const source=name=>read(name).replace(/^import .*$/gm,'').replaceAll('export ','')
export function volunteerTemplate(){
  const body=read('door.js').replace(/\r\n?/g,'\n')
  return read('door.html').replace('SCRIPT_DIGEST',hash('sha256',body,'base64')).replace('SCRIPT_HERE',()=>body)
}
export function render(doc,state=null,mode='recorded'){
  validate(doc)
  if(state)verify(project(doc),state.capture,state.nonce)
  const packet=state?{id:state.id,phase:state.phase,mode,proof:state.capture.proof}:null
  const data=JSON.stringify({doc,packet}).replaceAll('<','\\u003c').replaceAll('\u2028','\\u2028').replaceAll('\u2029','\\u2029')
  const js=['../openclaw/plugin/calendar.mjs','model.mjs','tasks.mjs','journal.mjs','sample.mjs','sheets.mjs','backup.mjs','door.mjs','desk.js'].map(source).join('\n')
  if(/<\\?\/script/i.test(js))throw Error('Unexpected script terminator')
  const script="'use strict';(()=>{const original="+data+';\nconst doorTemplate='+JSON.stringify(volunteerTemplate()).replaceAll('<','\\u003c')+';\n'+js+'\n})()'
  const digest=hash('sha256',script.replace(/\r\n?/g,'\n'),'base64')
  return '<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; script-src \'sha256-'+digest+'\'; img-src data:; form-action \'none\'; base-uri \'none\'">'+
    '<title>Bellkeeper · Temple office</title><style>'+read('desk.css').replaceAll('HILLS',Buffer.from(read('hills.svg')).toString('base64'))+'</style></head><body>'+
    '<div id="shell"></div><dialog id="pop"></dialog><div id="toast" role="status" hidden></div><div id="print"></div>'+
    '<input hidden id="file" type="file" accept="application/json,.json">'+
    '<script>'+script+'</script></body></html>\n'
}
