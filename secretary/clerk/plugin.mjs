// This plugin runs in the installed OpenClaw CLI with a one-job home directory.
import {readFileSync,unlinkSync} from 'node:fs'
import {join} from 'node:path'
import {hostJob} from './host.mjs'
import assert from 'node:assert/strict'
export default {
  id:'bellkeeper',
  name:'Bellkeeper Secretary',
  register(api){
    const description='Allocate lantern places and split a desk payment for human review'
    api.registerCli(({program})=>{
      program.command('bellkeeper').description(description).command('clerk').action(async()=>{
        const root=process.env.BELLKEEPER_ROOT
        const input=join(root,'clerk.json')
        const {job,nonce}=JSON.parse(readFileSync(input))
        unlinkSync(input)
        assert.match(nonce,/^[0-9a-f]{32}$/)
        const {checks,proof}=await hostJob('allocate',job,nonce)
        assert.deepEqual(checks,{workers:1,allowed:1,denials:3,unchanged:true})
        const {worker,policy}=proof.jobs[0]
        assert.equal(worker.nonce,nonce)
        const version=JSON.parse(readFileSync(join(root,'.claw-lab/node_modules/openclaw/package.json'))).version
        const result={nonce,version,plan:worker.report,policy,
          sandbox:proof.sandboxHash,uid:worker.uid,
          probes:['directory','ledger','outbox'].map(name=>({name,...worker.probes[name]}))}
        console.log(JSON.stringify(result))
      })
    },{descriptors:[{name:'bellkeeper',description,hasSubcommands:true}]})
  }
}
