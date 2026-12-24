import { spawn } from 'node:child_process'
import { resolve } from 'node:path'

// Run a fixed helper asynchronously. An OpenShell boot must never block the
// OpenClaw event loop. Permission codes go over stdin, outside the child argv.
export const hostJob=(action,...args)=>invoke('openclaw/jobs.mjs',action,args)
export const officeJob=(action,...args)=>invoke('office/session.mjs',action,args)
function invoke(file,action,args) {
  const root=process.env.BELLKEEPER_ROOT??resolve(import.meta.dirname,'../..')
  return new Promise(resolveResult=>{
    const fail=()=>resolveResult({error:'Check the local Bellkeeper queue before retrying.'})
    const proc=spawn(process.execPath,[file],{
      cwd:root,windowsHide:true,timeout:720000,stdio:['pipe','pipe','ignore']
    })
    let result=''
    proc.stdout.setEncoding('utf8')
    proc.on('error',fail)
    proc.stdin.on('error',fail)
    proc.stdout.on('data',chunk=>{
      if(result.length<65536)result+=chunk
    })
    proc.on('close',code=>{
      try{
        const value=JSON.parse(result)
        if(result.length>65536 || (code!==0&&!value.error))return fail()
        resolveResult(value)
      }catch{fail()}
    })
    proc.stdin.end(JSON.stringify({action,args}))
  })
}
