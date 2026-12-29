// Local operator only. This command never contacts Telegram.
import {Queue} from "./queue.mjs";
const [action,id,remote]=process.argv.slice(2);
if(!process.env.STATE_DIRECTORY)throw Error("state directory required");
const q=new Queue(process.env.STATE_DIRECTORY+"/selection.db");
try{
 if(action==="status"){
  console.log(q.db.prepare("select id,state,created,seq,json_extract(data,'$.sent') as sent,"+
   "case when state='desk_exported' then json_extract(data,'$.proof') end as proof "+
   "from proposals where ? is null or id=? order by created desc limit 60").all(id??null,id??null));
 }else{
  const row=q.find(id);
  if(!row)throw Error("missing");
  if(action==="withdraw"&&!["published","publishing","unknown","desk_exported"].includes(row.state)){
   q.move(row,"withdrawn",{item:null,html:null,text:null,source:null,photo:null,proof:null,preview:null});
  }else if(action==="confirm"&&row.state==="unknown"&&Number.isSafeInteger(Number(remote))&&Number(remote)>0){
   q.move(row,"published",{sent:Number(remote)});
  }else if(action==="reopen"&&["hold","unknown","desk_exported"].includes(row.state)&&remote==="verified-absent"){
   q.move(row,"ready",{rev:row.data.rev+1,photo:null,html:null,proof:null,preview:null,action:null,decision:null,exportReady:null});
  }else throw Error("not permitted");
 }
}finally{q.close()}
