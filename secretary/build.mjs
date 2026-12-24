// Create a private source staging directory. Never edit the main Desk checkout.
import {readFileSync,writeFileSync,copyFileSync,mkdirSync,mkdtempSync,readdirSync,cpSync,existsSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'
const here=import.meta.dirname, root=resolve(here,'..')
const original=join(root,'Keumkang-Desk')
const lab=join(root,'.desk-lab')
const temp=join(root,'.secretary')
mkdirSync(temp,{recursive:true})
const work=mkdtempSync(join(temp,'build-'))
const src=join(work,'source')
const direct=process.argv.includes('--direct')
mkdirSync(src)
const read=f=>readFileSync(join(src,f),'utf8')
const patch=(f,a,b)=>{
  const old=read(f)
  assert.equal(old.split(a).length,2,'Expected one hook in '+f+' at '+a)
  writeFileSync(join(src,f),old.replace(a,()=>b))
}
// Keep the staged native guide and tray consistent with the persistent book.
for(const f of readdirSync(original).filter(n=>/\.(cs|csproj)$/.test(n)||n==='packages.lock.json'))copyFileSync(join(original,f),join(src,f))
for(const f of ['Assets','Ui','English','Notices'])cpSync(join(original,f),join(src,f),{recursive:true})
copyFileSync(join(here,'Secretary.cs'),join(src,'Secretary.cs'))
cpSync(join(here,'clerk'),join(src,'Clerk'),{recursive:true})
copyFileSync(join(src,'English/index.html'),join(src,'English/book.html'))
cpSync(join(here,'ui'),join(src,'English'),{recursive:true})
patch('KeumkangDesk.csproj','<AssemblyName>Bellkeeper-English</AssemblyName>','<AssemblyName>Bellkeeper-Secretary</AssemblyName>')
patch('KeumkangDesk.csproj','<EmbeddedResource Include="English/*"',`<EmbeddedResource Include="Clerk/*.mjs" LogicalName="Clerk.%(Filename)%(Extension)" />
    <EmbeddedResource Include="English/*"`)
patch('Program.cs','"KeumkangEnglishPractice"','"SecretaryPractice"')
patch('Program.cs','folder=Path.Combine(presentation,Util.Today+"-"+Util.Id());','folder=Path.Combine(presentation,"main");')
patch('Program.cs','Reopening starts a fresh practice book. This book will stay on this PC.','Your local practice book will reopen next time.')
patch('Ui/bellkeeper.js','Use fictional records only. Choose Exit Bellkeeper English in the Windows tray and reopen to start fresh. Earlier practice books remain on this PC.','Use fictional records only. Bellkeeper Secretary reopens the same local practice book after exiting.')
patch('EnglishPractice.cs','"Bellkeeper English"','"Bellkeeper Secretary"')
writeFileSync(join(src,'Program.cs'),read('Program.cs').replaceAll('Bellkeeper English','Bellkeeper Secretary'))
patch('Program.cs','if(Bellkeeper.Enabled&&demo&&p=="/api/bellkeeper"',`if(EnglishPractice.Enabled&&demo&&p=="/api/clerk"&&HttpMethods.IsPost(r.Method)){
                var request=await Body<ClerkRequest>(ctx,3072);
                return Json(await store.Clerk(request,r.Headers["X-Desk-Instance"].ToString(),session,header,
                    ctx.RequestAborted,app.Lifetime.ApplicationStopping));
            }
            if(Bellkeeper.Enabled&&demo&&p=="/api/bellkeeper"`)
patch('Bellkeeper.cs','internal static bool Available=>Configuration()!=null;',`internal static bool Available=>Configuration()!=null;
    internal static (string node,string root) ClerkHost(){
        var host=Configuration();
        if(host==null||!Matches(Node(host),host.NodeHash))
            throw new DeskError("The registered Bellkeeper lab is unavailable. No plan was issued.",503);
        return (Node(host),host.Root);
    }`)
patch('Sample.cs','var event1=Add(',`Add(new Row{Kind="event",Name="Lotus lanterns",Category="연등",Amount=100000,NumberFrom=1,NumberTo=108,Day=Date(),End=Date(365),Place="Lotus Hall"});
        var event1=Add(`)
patch('English/english.js','<div class="navset">${enSections.map',`<div class="navset"><a class="navItem" style="text-decoration:none" href="/">\${ico('lotus',20)}Secretary</a>\${enSections.map`)
patch('Ui/app.js',"if(englishDesk){\n   if(!S.status.bellkeeperEnglish".replace('\n',read('Ui/app.js').includes('\r\n')?'\r\n':'\n'),`if(englishDesk){
   if(['member','request','ledger','event','plan','spirit'].includes(initialRoute))S.page=initialRoute;
   if(!S.status.bellkeeperEnglish`)
if(direct){
  copyFileSync(join(here,'direct/Inbox.cs'),join(src,'Inbox.cs'))
  copyFileSync(join(here,'direct/inbox.js'),join(src,'English/inbox.js'))
  patch('KeumkangDesk.csproj','<AssemblyName>Bellkeeper-Secretary</AssemblyName>','<AssemblyName>Haeju-OpenClaw</AssemblyName>')
  patch('Program.cs','"SecretaryPractice"','"HaejuOpenClawPractice"')
  patch('Program.cs','if(EnglishPractice.Enabled&&demo&&p=="/api/clerk"',`if(EnglishPractice.Enabled&&demo&&p=="/api/haeju-inbox"&&HttpMethods.IsPost(r.Method)){
                var inbox=await Body<InboxRequest>(ctx,256);
                session.Check(header);
                return Json(store.HaejuInbox(inbox,r.Headers["X-Desk-Instance"].ToString(),quiet));
            }
            if(EnglishPractice.Enabled&&demo&&p=="/api/clerk"`)
  for(const file of ['Program.cs','EnglishPractice.cs','English/index.html','Ui/bellkeeper.js','English/signed-out.html']){
    writeFileSync(join(src,file),read(file).replaceAll('Bellkeeper Secretary','Haeju · OpenClaw').replaceAll('Bellkeeper English','Haeju · OpenClaw'))
  }
  patch('English/index.html','<div id="stats">','<div id="incoming" class="audit" role="status">Haeju · Listening for OpenClaw requests on this PC</div><div id="stats">')
  patch('English/index.html','What can I help with?','Haeju front desk')
  patch('English/index.html','FRONT DESK ASSISTANT','KEUMKANG DESK · OPENCLAW')
  writeFileSync(join(src,'English/secretary.js'),read('English/secretary.js')+String.fromCharCode(10)+read('English/inbox.js'))
}
const local=join(lab,'sdk','dotnet.exe')
const dotnet=process.env.DOTNET_EXE||(existsSync(local)?local:'dotnet')
const env={...process.env,DOTNET_CLI_HOME:temp,DOTNET_CLI_TELEMETRY_OPTOUT:'1',DOTNET_NOLOGO:'1'}
if(existsSync(join(lab,'packages')))env.NUGET_PACKAGES=join(lab,'packages')
const run=(...args)=>{
  const r=spawnSync(dotnet,args,{cwd:src,env,stdio:'inherit',windowsHide:true})
  if(r.error)throw r.error
  if(r.status)process.exit(r.status)
}
// The public checkout ships the offline exercises. The operator's own movie
// and captions can be embedded from dist/Bellkeeper on presentation builds.
const assets=join(root,'dist/Bellkeeper')
const film=['Bellkeeper.mp4','Bellkeeper.srt','Bellkeeper.ko.srt','Bellkeeper.html','Reconciliation.html']
const presentation=film.every(f=>existsSync(join(assets,f)))
if(!presentation){
  writeFileSync(join(src,'KeumkangDesk.csproj'),read('KeumkangDesk.csproj').split('\n')
    .filter(line=>!['Demo.Movie','Demo.English','Demo.Korean'].some(key=>line.includes(key))).join('\n'))
  writeFileSync(join(src,'English/english.css'),read('English/english.css')+'\n[data-fn="bkFilm"]{display:none!important}\n')
}
const settings=['-p:BellkeeperDemo=true','-p:BellkeeperEnglish=true','-p:BellkeeperAssets='+(presentation?assets:join(root,'examples'))]
run('restore','--locked-mode','-p:NuGetAudit=false',...settings)
const out=join(work,'app')
run('publish','--no-restore','-c','Release','-r','win-x64','--self-contained',...settings,'-o',out)
cpSync(join(src,'Notices'),join(out,'Notices'),{recursive:true})
const exe=join(out,direct?'Haeju-OpenClaw.exe':'Bellkeeper-Secretary.exe')
assert.ok(existsSync(exe))
writeFileSync(join(temp,direct?'direct.txt':'latest.txt'),exe)
console.log(exe)
