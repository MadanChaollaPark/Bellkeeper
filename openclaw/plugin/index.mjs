import {calendar,officeMessage,dispatch as office,brief as officeBrief,command as officeCommand} from './office.mjs'
import { hostJob } from './host.mjs'
import { start, inspect, decide, publicView, followUp, recover, listTickets } from './workflow.mjs'

const description = 'Run and review Bellkeeper reconciliations'
const id = { type: 'string', pattern: '^[a-f0-9]{16}$' }
const status = (runId, reviews) => {
  try { return publicView(inspect(runId), reviews) }
  catch { return { error: 'Expected a known 16-character run ID.' } }
}

function output(action) {
  return async (...args) => {
    try {
      const state = await action(...args)
      if(state.error){console.error(state.error);process.exitCode=1;return}
      console.log(JSON.stringify(state))
      if (state.phase === 'held') process.exitCode = 2
    } catch (err) {
      const known=/^(?:Review busy or unavailable|Invalid run ID|Invalid run or case ID|Unknown or unreadable run|Wrong packet receipt|Receipt check stopped|No pending decision|No interrupted review|Choose local or openshell|Expected pending, interrupted)/
      console.error(known.test(err.message)?err.message:'Bellkeeper could not complete this action. Check status and the local setup.')
      process.exitCode = 1
    }
  }
}

export default {
  id: 'bellkeeper',
  name: 'Bellkeeper',
  description,
  register(api) {
    const briefTool={
      name:'bellkeeper_brief',label:'Explain a verified sample batch',
      description:'Recheck a demonstration run, explain offsetting differences and list what to verify next. Read only. Language en or ko.',
      parameters:{type:'object',properties:{id,language:{type:'string',enum:['en','ko']}},required:['id'],additionalProperties:false},
      async execute(_callId,params){
        const language=params?.language??'en'
        const valid=typeof params?.id==='string'&&/^[a-f0-9]{16}$/.test(params.id)&&['en','ko'].includes(language)&&
          Object.keys(params).every(k=>['language','id'].includes(k))
        const answer=valid?await hostJob('sampleBrief',params.id,language):null
        const details=answer&&!answer.error?answer:{error:'Use a verified demonstration ID with en or ko.'}
        return {content:[{type:'text',text:JSON.stringify(details)}],details,isError:!!details.error}
      }
    }
    const dispatchTool={
      name:'bellkeeper_dispatch', label:'Run one authorized Bellkeeper comparison',
      description:'Run only when asked with a current single-use permission. Fixed OpenShell protection. No file access arguments or delivery decision. Do not retry a spent permit.',
      parameters:{type:'object',additionalProperties:false,properties:{permit:{type:'string',pattern:'^[a-f0-9]{64}$'}},required:['permit']},
      async execute(_callId,params){
        const valid=params&&Object.keys(params).length===1&&typeof params.permit==='string'&&/^[a-f0-9]{64}$/.test(params.permit)
        const details=valid?await hostJob('dispatch',params.permit):{error:'Expected one single-use permission.'}
        return {content:[{type:'text',text:JSON.stringify(details)}],details,isError:!!details.error||details.phase==='held'}
      }
    }
    api.registerCli(({ program }) => {
      const group = program.command('bellkeeper').description(description)
      group.command('office <action> [values...]').description('Run the temple office. Use demo, huddle, date, scan, compare, queue, dispatch, cancel, list, prune, status, accept, reject or recover.')
        .action(output(officeCommand))
      group.command('start [mode]').description('Start local (unprotected) or openshell')
        .action(output(mode => start(mode)))
      group.command('inbox [mode]').description('Use both synthetic inbox CSVs in local (unprotected) or openshell mode')
        .action(output(mode => start(mode, 'inbox')))
      group.command('compare <format> <fingerprint>').description('Run one scanned batch now, keeping the permission inside the plugin')
        .action(output(async(format,fingerprint)=>{
          const issued=await hostJob('queue',format,fingerprint)
          if(issued.error)return issued
          return (await dispatchTool.execute('local-compare',{permit:issued.permit})).details
        }))
      group.command('agent-demo').description('Exercise both registered tools on the protected synthetic demo')
        .action(output(async()=>{
          const issued=await hostJob('queue','demo')
          if(issued.error)return issued
          const run=await dispatchTool.execute('local-dispatch',{permit:issued.permit})
          if(run.isError)return run.details
          const brief=await briefTool.execute('local-brief',{id:run.details.id,language:'en'})
          if(brief.isError)return brief.details
          const repeated=await dispatchTool.execute('local-repeat',{permit:issued.permit})
          if(!repeated.isError)throw Error('Permission reuse')
          return {dispatch:run.details,brief:brief.details,reuseBlocked:true}
        }))
      group.command('brief <id> [language]').description('Explain verified differences and next steps in en or ko')
        .action(output((run,lang)=>hostJob('brief',run,lang??'en')))
      group.command('scan [format]').description('Check the private inbox. Return counts and a file fingerprint only.')
        .action(output(format=>format===undefined?hostJob('scan'):hostJob('scan',format)))
      group.command('queue <format> [fingerprint]').description('Authorize one OpenShell comparison for 30 minutes')
        .action(output((format,fingerprint)=>fingerprint===undefined?hostJob('queue',format):hostJob('queue',format,fingerprint)))
      for(const action of ['dispatch','cancel']){
        group.command(action+' <permit>').description(action==='dispatch'?'Consume a permission to run one protected comparison':'Withdraw an unused permission')
          .action(output(code=>hostJob(action,code)))
      }
      group.command('prune').description('Discard expired unused permissions only').action(output(()=>hostJob('prune')))
      group.command('list [filter] [cursor]').description('Find pending, interrupted, held, closed or all local tickets')
        .action(output((filter,cursor)=>listTickets(filter,cursor)))
      group.command('recover <id>').description('Recheck interrupted work without approving or posting')
        .action(output(id=>recover(id)))
      group.command('status <id>').description('Inspect a saved run and its review queue')
        .action(output(id => inspect(id)))
      group.command('request <id> <case>').description('Prepare a receipt form for just one unresolved group')
        .action(output((id, group) => followUp(id, group)))
      group.command('recheck <id> <case>').description('Run a fresh comparison of only the rows with new receipts')
        .action(output((id, group) => followUp(id, group, true)))
      for (const decision of ['approve', 'reject']) {
        group.command(decision + ' <id> <receipt>')
          .description(decision + ' delivery only, leaving exceptions unresolved')
          .action(output((id, receipt) => decide(id, receipt, decision)))
      }
    }, { descriptors: [{ name: 'bellkeeper', description, hasSubcommands: true }] })

    api.registerCommand({
      name: 'bellkeeper', description: 'Check a Bellkeeper run by ID',
      acceptsArgs: true, requireAuth: true,
      handler(ctx) {
        const args=ctx.args?.trim()||''
        const office=/^office ([a-f0-9]{16})(?: (en|ko))?$/.exec(args)
        if(office)return officeMessage(office[1],office[2])
        return { text: JSON.stringify(status(args,false)) }
      }
    })
    api.registerTool(calendar)
    api.registerTool(office)
    api.registerTool(officeBrief)
    api.registerTool(briefTool)
    api.registerTool(dispatchTool)
    for (const reviews of [false, true]) {
      const label = reviews ? 'Bellkeeper review queue' : 'Bellkeeper status'
      api.registerTool({
        name: reviews ? 'bellkeeper_reviews' : 'bellkeeper_status',
        label, description: label + ' for a single run ID (read only).',
        parameters: { type: 'object', properties: { id }, required: ['id'], additionalProperties: false },
        async execute(_callId, params) {
          const details = status(params?.id, reviews)
          return { content: [{ type: 'text', text: JSON.stringify(details) }], details }
        }
      })
    }
  }
}
