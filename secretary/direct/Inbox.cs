using System.Text.Json;
using System.Text.RegularExpressions;

namespace KeumkangDesk;
internal record InboxRequest(string Op,string? Id=null);

internal sealed partial class Store
{
    // The desktop is the only receiver. No OpenClaw plugin gets a browser token,
    // database handle or ability to use the approval endpoint.
    internal object HaejuInbox(InboxRequest input,string book,bool quiet)
    {
        lock(gate){
            if(book!=instance||!EnglishPractice.Enabled||!Bellkeeper.Enabled)throw new DeskError("Book changed.",409);
            var root=quiet?Folder:Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Bellkeeper","HaejuOpenClawPractice");
            var folder=Path.Combine(root,"openclaw-inbox");
            Directory.CreateDirectory(folder);
            if(File.GetAttributes(folder).HasFlag(FileAttributes.ReparsePoint))throw new DeskError("Invalid inbox.");
            if((input.Op=="finish"||input.Op=="return")&&Util.IsId(input.Id)){
                var file=Path.Combine(folder,input.Id+".working");
                BookSafety.Plain(file);
                if(input.Op=="return")File.Move(file,Path.Combine(folder,input.Id+".json"));
                else File.Delete(file);
                return new {ok=true};
            }
            if(input.Op!="receive")throw new DeskError("Invalid inbox request.");
            foreach(var path in Directory.EnumerateFiles(folder).OrderBy(File.GetLastWriteTimeUtc).Take(128)){
                var file=new FileInfo(path);
                if(!Regex.IsMatch(file.Name,@"^[0-9a-f]{32}\.(json|working)$")||file.Attributes.HasFlag(FileAttributes.ReparsePoint))continue;
                var age=DateTime.UtcNow-file.LastWriteTimeUtc;
                if(age>TimeSpan.FromHours(1)||file.Length>4096){file.Delete();continue;}
                if(file.Extension==".working"&&age<TimeSpan.FromMinutes(12))continue;
                var id=Path.GetFileNameWithoutExtension(path);
                var claim=Path.Combine(folder,id+".working");
                if(path!=claim)File.Move(path,claim);
                try{
                    using var doc=JsonDocument.Parse(File.ReadAllBytes(claim));
                    var value=doc.RootElement;
                    var instruction=value.GetProperty("instruction").GetString();
                    var time=value.GetProperty("created").GetInt64();
                    var ageMs=DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()-time;
                    if(instruction is {Length:>0 and <=350} && !instruction.Any(char.IsControl) &&
                       ageMs is >=-15000 and <=3600000 && value.GetProperty("id").GetString()==id){
                        File.SetLastWriteTimeUtc(claim,DateTime.UtcNow);
                        return new {id,instruction};
                    }
                }catch(Exception e) when(e is JsonException or KeyNotFoundException or InvalidOperationException or FormatException){}
                File.Delete(claim);
            }
            return new {empty=true};
        }
    }
}
