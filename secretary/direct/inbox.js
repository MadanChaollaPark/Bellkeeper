// The existing Haeju planning and approval functions remain the sole write path.
const intake=$('#incoming')
let checking=false,activeIntake,edited=false
command.addEventListener('input',()=>{edited=true})
async function checkHaejuInbox(){
 if(!state||busy||dispatching||checking||pending||question||document.hidden)return
 if(activeIntake){
   if(document.body.dataset.page==='waiting'||document.body.dataset.page==='question')return
   const end=activeIntake
   activeIntake=null
   edited=false
   intake.textContent='OpenClaw · '+end.id.slice(0,8)+' · '+(document.body.dataset.page==='saved'?'Saved in Haeju':'Review closed')+' · Listening for new requests'
   await host('haeju-inbox',{op:'finish',id:end.id})
   return
 }
 if(document.body.dataset.page!=='home'||edited||document.activeElement===command)return
 checking=true
 try{
    const r=await host('haeju-inbox',{op:'receive'})
    if(!r.id)return
    activeIntake=r
    intake.textContent='From OpenClaw · '+r.id.slice(0,8)+' · '+r.instruction
    if(document.body.dataset.page!=='home'||busy||pending||edited||dispatching){
       intake.textContent+=' · Finish the current task, then return to the front desk.'
       activeIntake=null
       await host('haeju-inbox',{op:'return',id:r.id})
       return
    }
    command.value=r.instruction;updateHint()
    dispatching=true
    try{await run()}catch(e){error(e.message)}
    finally{dispatching=false}
 }finally{checking=false}
}
document.addEventListener('click',e=>{
 if(e.target.closest('[data-act=home],[data-view=home],#refresh,#go'))edited=false
})
function listen(){checkHaejuInbox().catch(()=>{intake.textContent='OpenClaw inbox unavailable. Refresh this desk to retry.'})}
setInterval(listen,1600)
listen()
