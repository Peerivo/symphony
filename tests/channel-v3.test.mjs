import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {Queue} from "../scripts/telegram/queue.mjs";
import {Editor} from "../scripts/telegram/editor.mjs";
import {localQueue,telegram,verify} from "../scripts/telegram/bot.mjs";
import {caption} from "../scripts/telegram/card.mjs";
const item={question:"Как справиться с тревогой о будущем?",answer:"Первое предложение. Второе предложение.",
 verses:[{url:"https://azbyka.ru/biblia/in/?Mt.6:34",label:"Мф. 6:34"}],father:{url:"https://azbyka.ru/otechnik/",label:"Феофан Затворник"}};
const sample={item,version:"selection-1"};
const owner=124,channel=-10043;
function rig(t,file=":memory:",fail=false){
 const q=new Queue(file);t.after(()=>q.close());
 const calls=[];
 const api=async(method,params,photo)=>{
  calls.push({method,params,photo});
  if(fail&&method==="copyMessage")throw Error("timeout");
  return {message_id:calls.length};
 };
 const editor=new Editor(q,api,owner,channel);
 const id=q.add(sample);
 const click=(r,action,actor=owner,chat=owner)=>editor.handle({callback_query:{
   id:"abc",from:{id:actor},message:{chat:{type:"private",id:chat},message_id:r.data.control},data:id+":"+r.data.rev+":"+action}});
 const copies=()=>calls.filter(x=>x.method==="copyMessage");
 return {id,q,calls,editor,click,copies};
}
test("owner approves twice, exact photo copied without buttons or regenerated text",async t=>{
 const {q,id,editor,calls,click,copies}=rig(t);
 assert.equal(q.add(sample),id);
 assert.equal(calls.length,0);
 const r=await editor.offer();
 await click(r,"publish");await click(r,"prepare",41);await click(r,"prepare",owner,999);
 assert.equal(q.find(id).state,"select");
 const v=await click(r,"prepare");
 assert.equal(copies().length,0);
 const photo=calls[v.data.source-1];
 assert.equal(photo.method,"sendPhoto");assert.equal(photo.params.reply_markup,undefined);
 assert.ok(photo.photo.length>8000);assert.match(photo.params.caption,/Святоотеческие/);
 assert.equal(photo.params.caption,caption(item));
 await click(v,"publish",42);
 assert.equal(copies().length,0);
 await click(v,"publish");await click(v,"publish");
 assert.equal(copies().length,1);
 assert.deepEqual(copies()[0].params,{chat_id:channel,from_chat_id:owner,message_id:v.data.source});
 assert.equal(q.find(id).state,"published");
 assert.ok(q.find(id).data.sent);
});
test("revision invalidates previous buttons, manual corrections require fresh approval",async t=>{
 const {q,id,editor,click,copies}=rig(t);
 const first=await click(await editor.offer(),"prepare");
 const second=await click(first,"redo");
 assert.notEqual(first.data.hash,second.data.hash);
 assert.notEqual(first.data.html,second.data.html);
 await click(first,"publish");
 const prompt=await click(second,"edit");
 const reply={from:{id:owner},chat:{id:owner,type:"private"},reply_to_message:{message_id:prompt.data.control},text:"Изменённый текст <проверка>."};
 await editor.handle({message:{...reply,from:{id:27}}});
 assert.equal(q.find(id).state,"editing");
 const final=await editor.handle({message:reply});
 assert.match(final.data.html,/&lt;проверка&gt;/);
 await click(second,"publish");assert.equal(copies().length,0);
 await click(final,"cancel");await click(final,"publish");assert.equal(copies().length,0);
 assert.equal(q.find(id).state,"cancelled");
});
test("rejection, stale messages and expired consent",async t=>{
 const {q,id,editor,click,copies}=rig(t);
 const r=await editor.offer();
 await click(r,"reject");await click(r,"prepare");
 assert.equal(q.find(id).state,"rejected");assert.equal(copies().length,0);
 q.db.exec("update proposals set created=1");q.clean();assert.equal(q.find(id),undefined);
 assert.throws(()=>q.add({...sample,version:"old"}));
 assert.throws(()=>caption({...item,father:{label:"x",url:"https://unrelated.example"}}));
});
test("lost response and restart do not re-publish",async t=>{
 const dir=mkdtempSync(join(tmpdir(),"selection-"));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const file=join(dir,"test.db");
 const a=rig(t,file,true);
 const v=await a.click(await a.editor.offer(),"prepare");
 await a.click(v,"publish");
 assert.equal(a.q.find(a.id).state,"unknown");
 const b=rig(t,file);b.q.recover();
 await b.click(v,"publish");await b.editor.offer();
 assert.equal(b.copies().length,0);assert.equal(a.copies().length,1);
 b.q.db.exec("update proposals set state='publishing'");
 b.q.recover();assert.equal(b.q.find(b.id).state,"unknown");
});
test("concurrent presses, button substitution and changed destination",async t=>{
 const a=rig(t);
 const v=await a.click(await a.editor.offer(),"prepare");
 const wrong={...v,data:{...v.data,control:9909}};
 await a.click(wrong,"publish");a.editor.channel=-9876;
 await a.click(v,"publish");assert.equal(a.copies().length,0);
 a.editor.channel=channel;
 await Promise.allSettled([a.click(v,"publish"),a.click(v,"publish")]);
 assert.equal(a.copies().length,1);
});
test("web producer cannot read queue, writer cannot nominate",async t=>{
 const q=new Queue(":memory:");const key="a".repeat(64),writer="b".repeat(64);
 const server=localQueue(q,key,writer);
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
 t.after(()=>{server.close();q.close()});
 const call=(path,k,data)=>fetch("http://127.0.0.1:"+server.address().port+"/"+path,{method:"POST",headers:{authorization:"Bearer "+k,"content-type":"application/json"},body:JSON.stringify(data)});
 const s={version:"selection-1",item:{question:item.question}};
 assert.equal((await call("select",writer,s)).status,403);
 assert.equal((await call("select",key,s)).status,202);
 assert.equal((await call("claim",key,{})).status,403);
 const r=await (await call("claim",writer,{})).json();
 assert.equal(r.question,item.question);assert.equal(q.claim(),undefined);
 assert.equal((await call("finish",writer,{...r,item})).status,200);
 assert.equal((await call("finish",writer,{...r,item})).status,400);
 assert.equal(q.first("ready").data.item.answer,item.answer);
});
test("no webhook takeover, Telegram protocol is multipart for photo only",async()=>{
 await assert.rejects(verify(async m=>m==="getMe"?{id:12}:{url:"https://existing.example"},owner,channel),/dedicated/);
 const post=telegram("101:"+"x".repeat(34),async (url,init)=>{
  assert.ok(url.endsWith("/sendPhoto"));assert.equal(init.redirect,"error");
  assert.ok(init.body instanceof FormData);assert.equal(init.body.get("photo").type,"image/jpeg");
  return Response.json({ok:true,result:{message_id:7}});
 });
 assert.equal((await post("sendPhoto",{chat_id:owner},Buffer.from("fake"))).message_id,7);
});
test("live rewrite uses only the question, discards old approval, and returns a fresh preview",async t=>{
 const a=rig(t);
 a.editor.writer=true;
 const first=await a.click(await a.editor.offer(),"prepare");
 await a.click(first,"redo");
 assert.equal(a.q.find(a.id).state,"rewrite");
 const job=a.q.claim();
 assert.equal(job.revision,true);
 assert.deepEqual(Object.keys(job).sort(),["id","question","revision","seq"]);
 await a.click(first,"publish");
 assert.equal(a.copies().length,0);
 a.q.finish({...job,item:{...item,answer:"Заново подготовленный ответ."}});
 const changed=await a.editor.offer();
 assert.equal(changed.state,"review");assert.match(changed.data.html,/Заново/);
 await a.click(first,"publish");assert.equal(a.copies().length,0);
 await a.click(changed,"redo");
 a.q.finish({...a.q.claim(),item:null});
 const fallback=await a.editor.offer();
 assert.match(fallback.data.html,/Заново/);assert.equal(a.copies().length,0);
 await a.click(fallback,"publish");assert.equal(a.copies()[0].params.message_id,fallback.data.source);
});
test("oversize answer always waits for an explicit edit",async t=>{
 const a=rig(t);
 a.q.move(a.q.find(a.id),"ready",{item:{...item,answer:"текст ".repeat(200)}});
 const r=await a.click(await a.editor.offer(),"prepare");
 assert.equal(r.state,"editing");assert.equal(a.copies().length,0);
});
