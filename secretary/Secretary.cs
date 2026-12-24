using System.Diagnostics;
using System.Reflection;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;

namespace KeumkangDesk;

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
internal record Intention(string Kind, string? Name=null, string? Spouse=null,
    int Count=0, long Amount=0, string? Reference=null,bool Add=false);

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
internal record ClerkRequest(string Op,long Version,string Day,Intention? Intent=null,
    string? Ticket=null,bool Confirmed=false);

internal record Allocation(string Kind,int Count,int Members,int Existing,long Amount,
    long Fee,int Start,int Stop,int[] Occupied);
internal record Line(int Slot,long Charge,long Paid);
internal record Proposal(int Create,Line[] Lines,long Due,long Receipt);
internal record Probe(string Name,string Code,string Id);
internal record Result(string Nonce,string Version,Proposal Plan,string Policy,string Sandbox,int Uid,Probe[] Probes);
internal record WorkOrder(Intention Intent,Row Head,Row? Spouse,Row? Event,Row? Request,Allocation Job);
internal record Pending(string Ticket,string Book,long Version,string Day,long Session,
    long Start,WorkOrder Order,Result Result);

internal static class ClerkRunner
{
    internal static async Task<Result> Run(Allocation job,CancellationToken token)
    {
        var cfg=Bellkeeper.ClerkHost();
        string path=Directory.CreateTempSubdirectory("Bellkeeper-clerk-").FullName;
        try{
            foreach(string name in new[]{"launch","tasks","plugin","jobs"}){
                using var s=Assembly.GetExecutingAssembly().GetManifestResourceStream("Clerk."+name+".mjs")!;
                using var f=new FileStream(Path.Combine(path,name+".mjs"),FileMode.CreateNew,FileAccess.Write);
                s.CopyTo(f);
            }
            var info=new ProcessStartInfo(cfg.node){
                WorkingDirectory=cfg.root,UseShellExecute=false,CreateNoWindow=true,
                RedirectStandardInput=true,RedirectStandardOutput=true,RedirectStandardError=true
            };
            info.ArgumentList.Add(Path.Combine(path,"launch.mjs"));
            info.Environment.Clear();
            foreach(string key in new[]{"SystemRoot","WINDIR","TEMP","TMP","PATH","ComSpec","PATHEXT","LOCALAPPDATA"})
                info.Environment[key]=Environment.GetEnvironmentVariable(key);
            var nonce=Util.Id();
            using var p=Process.Start(info)??throw new DeskError("Cannot launch the protected planner.",503);
            using var cancel=token.Register(()=>{try{p.Kill(true);}catch{}});
            var output=p.StandardOutput.ReadToEndAsync(token);
            var errors=p.StandardError.ReadToEndAsync(token);
            await p.StandardInput.BaseStream.WriteAsync(JsonSerializer.SerializeToUtf8Bytes(new {job,nonce},Util.Json),token);
            p.StandardInput.Close();
            await p.WaitForExitAsync(token);
            await errors;
            var json=await output;
            if(p.ExitCode!=0||json.Length>8192)throw new InvalidDataException();
            var result=JsonSerializer.Deserialize<Result>(json,Util.Json)!;
            if(result.Nonce!=nonce||result.Version!="2026.12.13"||result.Uid!=1000||
               result.Sandbox!="326ee26df8f8575ba761470757a12fe5c1cdc904ba064b81946692dd0328dd40"||
               result.Policy!="aee5d4feeb329051c1f46ed0f1b1960a8f111a842743c013fb2a2448d5c2caf4"||
               !result.Probes.Select(x=>x.Name).SequenceEqual(new[]{"directory","ledger","outbox"})||
               result.Probes.Any(x=>x.Code!="EACCES"||!Regex.IsMatch(x.Id,@"^[0-9]+/[0-9]+$"))||
               result.Probes.Select(x=>x.Id).Distinct().Count()!=3)
                throw new InvalidDataException();
            return result;
        }catch(Exception e) when(e is not DeskError){
            throw new DeskError("The protected planner could not finish. No changes were made. Check the registered OpenClaw lab.",503);
        }finally{
            try{Directory.Delete(path,true);}catch(IOException){}
        }
    }
}

internal sealed partial class Store
{
    readonly SemaphoreSlim planning=new(1,1);
    readonly Dictionary<string,Pending> pending=new();
    static DeskError Outdated()=>new("The book or working date changed. Refresh and request a new plan.",409);
    void Match(ClerkRequest cmd,string book)
    {
        if(!Bellkeeper.Enabled||!EnglishPractice.Enabled||instance!=book||cmd.Version!=version||cmd.Day!=Util.Today)
            throw Outdated();
    }
    static string CleanName(string? text)
    {
        var name=Regex.Replace(Util.Clean(text,60)??"",@"\s+"," ");
        if(!Regex.IsMatch(name,@"^\p{L}[\p{L}\p{M}'’ -]{0,59}$")||
           Regex.IsMatch(name,@"\b(and|wife|husband|spouse|family|unknown|null|reserve|register|donate|cash|his|her|their|payment)\b",RegexOptions.IgnoreCase|RegexOptions.CultureInvariant))
            throw new DeskError("Enter each person’s actual name. Never use a relationship as a name.");
        return name;
    }
    Row Identify(string? text, bool allowNew)
    {
        var name=CleanName(text);
        static string Key(string input)=>Regex.Replace(input.Normalize(NormalizationForm.FormKC),@"\s+","").ToUpperInvariant();
        var key=Key(name);
        var found=rows.Values.Where(x=>x.Kind=="member"&&!x.Deleted&&Key(x.Name!)==key).Take(2).ToArray();
        if(found.Length>1)throw new DeskError("Two members share this name. Review the member list first.",409);
        if(found.Length==1)return found[0];
        if(!allowNew)throw new DeskError("No matching member. Start the command with Register to add them.");
        return new Row{Id=Util.Id(),Kind="member",Name=name,Relation="대주",Since=Util.Today};
    }
    WorkOrder MakeOrder(Intention intent)
    {
        if(intent.Kind is not ("register" or "reserve" or "donate" or "settle")||
           intent.Amount is <0 or >9999999999L)throw new DeskError("Use a supported action and a whole won amount.");
        Row head;Row? spouse=null,ev=null,req=null;
        long fee=0;int start=0,stop=0;int[] occupied=[];
        var active=rows.Values.Where(r=>!r.Deleted).ToArray();
        if(intent.Kind=="settle"){
            if(intent.Name!=null||intent.Spouse!=null||intent.Reference==null||!Regex.IsMatch(intent.Reference,@"^R[0-9]{6}$"))
                throw new DeskError("Give the exact request code, such as R000002.");
            req=active.SingleOrDefault(x=>x.Kind=="request"&&x.Code==intent.Reference)
                ??throw new DeskError("Request not found.",409);
            head=Find(req.Link)??throw new DeskError("Use the native book for a guest payment.",409);
            if(NeedsReview(req))throw new DeskError("Check this request at the front desk before posting.",409);
            fee=req.Amount-Paid(req.Id);
            if(intent.Amount<=0||intent.Amount>fee)throw new DeskError($"The open balance is ₩{fee:N0}. Check the cash amount.",409);
            if(active.Any(x=>x.Kind=="ledger"&&x.RequestId==req.Id&&x.Day==Util.Today&&x.Amount==intent.Amount))
                throw new DeskError("An equal payment already exists today. Review it in Cashbook first.",409);
        }else{
            if(intent.Reference!=null)throw new DeskError("A request code is only valid for a payment.");
            head=Identify(intent.Name,intent.Add);
            if(intent.Spouse!=null){
                spouse=Identify(intent.Spouse,intent.Add);
                if(head.Id==spouse.Id||string.Equals(head.Name!.Normalize(NormalizationForm.FormKC).Replace(" ",""),spouse.Name!.Normalize(NormalizationForm.FormKC).Replace(" ",""),StringComparison.OrdinalIgnoreCase)||
                   head.Link!=null||(spouse.Rev!=0&&(spouse.Link!=head.Id||spouse.Relation!="배우자"))||
                   active.Any(r=>r.Kind=="member"&&r.Link==head.Id&&r.Relation=="배우자"&&r.Id!=spouse.Id))
                    throw new DeskError("Check these names and their household links. Existing families cannot be reassigned here.",409);
                if(spouse.Rev==0){spouse.Link=head.Id;spouse.Relation="배우자";}
            }
            if(intent.Kind=="register"&&(intent.Amount!=0||head.Rev!=0&&spouse is not {Rev:0}))
                throw new DeskError("No new member to register. Check the existing household.",409);
            if(intent.Kind=="donate"){
                if(intent.Amount<=0)throw new DeskError("Enter the amount received.");
                if(active.Any(r=>r.Kind=="ledger"&&r.Link==head.Id&&r.Flow=="in"&&r.Day==Util.Today&&r.Amount==intent.Amount))
                    throw new DeskError("An equal payment exists today. Review the cashbook before adding another.",409);
            }
            if(intent.Kind=="reserve"){
                var matches=active.Where(x=>x.Kind=="event"&&x.Name=="Lotus lanterns"&&x.Category=="연등"&&
                    string.CompareOrdinal(x.Day,Util.Today)<=0&&string.CompareOrdinal(x.End,Util.Today)>=0).ToArray();
                if(matches.Length!=1||matches[0].NumberFrom==null||matches[0].NumberTo==null)
                    throw new DeskError("One active, numbered Lotus lanterns event is required.",409);
                ev=matches[0];start=ev.NumberFrom!.Value;stop=ev.NumberTo!.Value;fee=ev.Amount;
                if(intent.Count is <1 or >8||stop-start>=1000||fee<1||fee>9999999999L||intent.Amount>fee*intent.Count)
                    throw new DeskError("Choose 1–8 lanterns and a payment no higher than their total fee.");
                var family=head.Link??head.Id;
                if(active.Any(r=>r.Kind=="request"&&r.EventId==ev.Id&&
                    (Find(r.Link)?.Link??r.Link)==family))
                    throw new DeskError("This household already has a Lotus lantern booking. Review Requests before booking again.",409);
                var used=UsedSlots(ev.Id);
                occupied=Enumerable.Range(start,stop-start+1).Where(n=>used.Contains(n.ToString(System.Globalization.CultureInfo.InvariantCulture))).ToArray();
                if(occupied.Length!=used.Count||stop-start+1-occupied.Length<intent.Count)
                    throw new DeskError("Insufficient places or an unnumbered reservation. Review the event.",409);
            }
        }
        if(intent.Kind!="reserve"&&intent.Count!=0||intent.Kind=="settle"&&intent.Add)
            throw new DeskError("Inconsistent action.");
        int members=spouse==null?1:2,existing=(head.Rev==0?0:1)+(spouse is {Rev:>0}?1:0);
        return new(intent,head,spouse,ev,req,new(intent.Kind,intent.Count,members,existing,intent.Amount,fee,start,stop,occupied));
    }

    // Recompute every proposed field under the native write lock. Worker output
    // carries no record IDs, names, SQL, authorization, methods or free text.
    List<Row> PrepareRows(WorkOrder order,Proposal proposal)
    {
        var (intent,head,spouse,ev,req,job)=order;
        var records=new List<Row>();
        if(head.Rev==0)records.Add(head with {});
        if(spouse is {Rev:0})records.Add(spouse with {});
        var places=ev==null?new HashSet<string>():UsedSlots(ev.Id);
        int next=0;
        long left=intent.Amount,due=0;
        int expected=ev==null?(left==0?0:1):intent.Count;
        if(proposal.Create!=records.Count||proposal.Receipt!=left||proposal.Lines.Length!=expected)
            throw new DeskError("The proposed items do not match the request.",409);
        foreach(var line in proposal.Lines){
            if(ev!=null){
                req=new Row{Id=Util.Id(),Kind="request",Day=Util.Today,End=ev.End,EventId=ev.Id,Link=head.Id,
                    Name=ev.Name,Category=ev.Category,Amount=ev.Amount,Participants=spouse==null?null:[head.Id,spouse.Id]};
                Slot(req,ev,places,ref next);
                records.Add(req);
            }
            var charge=intent.Kind=="donate"?left:job.Fee;
            long paid=Math.Min(charge,left);
            if((ev==null?line.Slot!=0:req!.Place!=line.Slot.ToString(System.Globalization.CultureInfo.InvariantCulture))||
               charge!=line.Charge||paid!=line.Paid)throw new DeskError("Slot or payment validation failed.",409);
            left-=paid;due+=charge-paid;
            if(paid>0)records.Add(req==null?new Row{Id=Util.Id(),Kind="ledger",Link=head.Id,
                Name="Cash donation",Flow="in",Day=Util.Today,Category="시주",Method="현금",Amount=paid}
                :Payment(req,paid,Util.Today,"현금"));
        }
        if(left!=0||proposal.Due!=due)throw new DeskError("Cash allocation failed.",409);
        if(intent.Amount>0){
            var office=rows.Values.Single(x=>!x.Deleted&&x.Kind=="office");
            records.Add(new Row{Id=Util.Id(),Kind="receipt",Day=Util.Today,Name=head.Name,Link=head.Id,
                Category="시주금",Amount=intent.Amount,State="issued",PrintCount=0,
                Issuer=string.Join(" · ",new[]{office.Name,office.Address,office.Phone}.Where(x=>!string.IsNullOrWhiteSpace(x))),
                ReceiptLines=records.Where(x=>x.Kind=="ledger").Select(x=>x.Id).ToArray()});
        }
        long cursor=version;
        foreach(var row in records){row.Rev=++cursor;row.Normalize();}
        GuardPosting(records);
        VerifyContents(new Bundle(3,Util.Stamp(),instance,cursor,[..rows.Values,..records],[],bridge),true);
        return records;
    }

    internal async Task<object> Clerk(ClerkRequest cmd,string book,LocalSession session,string header,
        CancellationToken closed,CancellationToken stopping)
    {
        if(cmd.Op is "approve" or "cancel"){
            lock(gate){
                session.Check(header);
                if(cmd.Ticket==null||cmd.Intent!=null||!pending.Remove(cmd.Ticket,out var pendingPlan)||
                   pendingPlan.Session!=session.Generation||pendingPlan.Book!=book||pendingPlan.Version!=cmd.Version||
                   pendingPlan.Day!=cmd.Day||Stopwatch.GetElapsedTime(pendingPlan.Start)>TimeSpan.FromMinutes(5))
                    throw new DeskError("This plan expired or was already closed. Check the saved records.",409);
                if(cmd.Op=="cancel")return new {cancelled=true};
                Match(cmd,book);
                if(!cmd.Confirmed)throw new DeskError("Confirm the details before saving.",403);
                var list=PrepareRows(pendingPlan.Order,pendingPlan.Result.Plan);
                session.Check(header);
                Match(cmd,book);
                if(closed.IsCancellationRequested||stopping.IsCancellationRequested)throw new DeskError("Session closed.",409);
                var nonce=pendingPlan.Result.Nonce;
                Commit(list,"Bellkeeper · clerk","Approved "+pendingPlan.Order.Intent.Kind,nonce,
                    fingerprint:Fingerprint("clerk",new {nonce,cmd.Version,cmd.Day,pendingPlan.Order.Intent}));
                pending.Clear();
                return new {version,items=list.Select(x=>new {x.Id,x.Kind,x.Code,x.Place,x.Amount})};
            }
        }
        if(cmd.Op!="plan"||cmd.Intent==null||cmd.Ticket!=null||cmd.Confirmed)throw new DeskError("Invalid plan request.");
        if(!await planning.WaitAsync(0,closed))throw new DeskError("A plan is already being prepared.",409);
        try{
            WorkOrder order;
            lock(gate){
                Match(cmd,book);
                order=MakeOrder(cmd.Intent);
            }
            using var limit=CancellationTokenSource.CreateLinkedTokenSource(closed,stopping);
            limit.CancelAfter(TimeSpan.FromMinutes(5));
            var result=await ClerkRunner.Run(order.Job,limit.Token);
            lock(gate){
                session.Check(header);
                Match(cmd,book);
                var list=PrepareRows(order,result.Plan);
                Match(cmd,book);
                var ticket=Util.Secret();
                pending.Clear();
                pending[ticket]=new(ticket,book,version,cmd.Day,session.Generation,Stopwatch.GetTimestamp(),order,result);
                static object Person(Row r)=>new {r.Name,r.Code,isNew=r.Rev==0};
                return new {ticket,version,cmd.Day,kind=cmd.Intent.Kind,head=Person(order.Head),
                    spouse=order.Spouse==null?null:Person(order.Spouse),eventName=order.Event?.Name,
                    reference=order.Request?.Code,description=order.Request?.Name,
                    changes=list.Count,proof=result};
            }
        }finally{planning.Release();}
    }
}
