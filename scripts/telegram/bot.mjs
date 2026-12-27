import {createServer} from "node:http";
import {readFileSync} from "node:fs";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {setTimeout as delay} from "node:timers/promises";
import {Queue} from "./queue.mjs";
import {Editor} from "./editor.mjs";

export function telegram(token,request=fetch){
 if(!/^\d+:[a-zA-Z0-9_-]{30,}$/.test(token))throw Error("credential");
 return async(method,params,photo)=>{
  let body,headers={};
  if(photo){
   body=new FormData();
   for(const [k,v] of Object.entries(params))body.set(k,String(v));
   body.set("photo",new Blob([photo],{type:"image/jpeg"}),"symphony.jpg");
  }else{
   headers["Content-Type"]="application/json";body=JSON.stringify(params);
  }
  const r=await request("https://api.telegram.org/bot"+token+"/"+method,
    {method:"POST",body,headers,redirect:"error",signal:AbortSignal.timeout(35000)});
  const reply=await r.json();
  if(!r.ok||!reply.ok)throw Error("telegram");
  return reply.result;
 };
}
export function localQueue(queue,secret,worker){
 if(!/^[a-f0-9]{64}$/.test(secret)||!/^[a-f0-9]{64}$/.test(worker)||secret===worker)throw Error("key");
 let minute=0,n=0;
 const server=createServer(async(req,res)=>{
  function out(code,obj={}){
   res.writeHead(code,{"Content-Type":"application/json","Cache-Control":"no-store"});res.end(JSON.stringify(obj));
  }
  if(req.method!=="POST"||req.headers.origin||req.headers.authorization!=="Bearer "+(req.url==="/select"?secret:worker)||
     req.headers["content-type"]!=="application/json")return out(403);
  try{
   let raw="";
   req.setEncoding("utf8");
   for await(const part of req){raw+=part;if(raw.length>16000)return out(413)}
   const data=JSON.parse(raw);
   if(req.url==="/select"){
    const m=Math.floor(Date.now()/60000);if(m!==minute){minute=m;n=0}
    if(++n>6)return out(429);
    queue.add(data);return out(202);
   }
   if(req.url==="/claim")return out(200,queue.claim()??null);
   if(req.url==="/finish"){queue.finish(data);return out(200)}
   return out(404);
  }catch(e){out(e.message==="budget"?429:400)}
 });
 server.requestTimeout=5000;
 return server;
}
export async function verify(api,owner,channel){
 const me=await api("getMe",{});
 const hook=await api("getWebhookInfo",{});
 if(hook.url)throw Error("dedicated bot required");
 const account=await api("getChat",{chat_id:owner});
 const chat=await api("getChat",{chat_id:channel});
 const rights=await api("getChatMember",{chat_id:channel,user_id:me.id});
 if(account.type!=="private"||account.id!==owner||chat.type!=="channel"||chat.id!==channel||
   !rights.can_post_messages)throw Error("access");
 return me.id;
}
async function run(){
 if(process.env.SYMPHONY_CHANNEL_LIVE!=="yes")throw Error("disabled");
 const credential=name=>readFileSync(join(process.env.CREDENTIALS_DIRECTORY,name),"utf8").trim();
 const owner=Number(credential("owner-id")),channel=Number(credential("channel-id"));
 const api=telegram(credential("bot-token"));
 const me=await verify(api,owner,channel);
 const q=new Queue(join(process.env.STATE_DIRECTORY,"selection.db"));
 const editor=new Editor(q,api,owner,channel,true);
 const identity=JSON.stringify([me,owner,channel]);
 if(q.get("identity")&&q.get("identity")!==identity)throw Error("destination changed");
 q.put("identity",identity);
 q.recover();
 localQueue(q,credential("selection-key"),credential("writer-key")).listen(3568,"127.0.0.1");
 let nextClean=0;
 while(true){
  try{
   if(Date.now()>nextClean){q.clean();nextClean=Date.now()+60000}
   await editor.offer();
   const updates=await api("getUpdates",{offset:Number(q.get("offset")||0),timeout:4,limit:10,allowed_updates:["callback_query","message"]});
   for(const update of updates){
    if(update.update_id<Number(q.get("offset")||0))continue;
    await editor.handle(update);
    q.put("offset",update.update_id+1);
   }
  }catch{console.error("selection transport unavailable");await delay(15000)}
 }
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 run().catch(()=>{console.error("selection service could not start");process.exitCode=1});
}
