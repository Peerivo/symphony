import test from 'node:test';
import assert from 'node:assert/strict';
import {Queue} from '../scripts/telegram/queue.mjs';
import {Desk} from '../scripts/editorial/desk.mjs';
import {ownerPhoto,deliverPreview} from '../scripts/editorial/photo.mjs';
import {digest} from '../scripts/telegram/card.mjs';

async function setup(t,custom={}){
 const q=new Queue(':memory:');t.after(()=>q.close());
 const id=q.add({version:'selection-1',item:{question:'Как научиться прощать?',answer:'Проверка оформления.',
  verses:[{url:'https://azbyka.ru/biblia/?Mt.6:14',label:'Мф. 6:14'}]}});
 const events=[],calls=[];
 const desk=new Desk(q,{send:async event=>{
  const action_id=digest(event.request_id).slice(0,32);
  events.push({...event,action_id,decision:'approve',decision_id:digest(JSON.stringify([1,action_id]))});
  return {ok:true,action_id,message_id:1,recipients:1};
 }});
 await desk.offer();desk.decide(events[0]);
 const {data:{proof}}=await desk.design(id);
 const transport=ownerPhoto({key:'s'.repeat(44),owner:'12',bot:'34'},async(url,params)=>{
  const operation=url.split('/').pop();
  assert.equal(url,'https://notify-egress.peerivo.net/v1/owner/transport/'+operation);
  assert.equal(params.redirect,'error');
  calls.push({operation,body:JSON.parse(params.body)});
  const identity={ok:true,bot_id:'34',chat_id:'12',chat_type:'private'};
  if(operation==='symphonyCheck'){
   if(custom.withdraw)q.move(q.find(id),'withdrawn',{item:null,photo:null,html:null});
   return Response.json({...identity,username:custom.bot||'peerivo_notify_bot'});
  }
  if(custom.timeout)throw Error('timeout');
  return Response.json({...identity,message_id:21,...custom.badReceipt});
 });
 return {desk,id,q,events,calls,run:()=>deliverPreview(desk,id,proof,transport)};
}
test('owner sees exact image and caption once, separate second approval follows receipt',async t=>{
 const {desk,id,events,calls,run,q}=await setup(t);
 const saved=desk.asset(id,'desk_layout');
 await Promise.allSettled([run(),run()]);
 assert.deepEqual(calls.map(x=>x.operation),['symphonyCheck','symphonyCheck','symphonyPhoto']);
 assert.deepEqual(calls.at(-1).body,{owner_id:'12',bot_id:'34',caption:saved.html,jpeg:saved.photo.toString('base64')});
 assert.equal(q.find(id).state,'desk_preview');
 await desk.offer();
 assert.match(events[1].body,/№21/);assert.equal(q.find(id).state,'desk_final');
 await assert.rejects(run());assert.equal(calls.length,3);
});
test('wrong bot or withdrawal during preflight blocks the photo',async t=>{
 for(const options of [{bot:'other'},{withdraw:true}]){
  const {run,calls}=await setup(t,options);await assert.rejects(run());assert.equal(calls.length,1);
 }
});
test('unknown outcome and foreign recipient receipt never lead to second approval or replay',async t=>{
 for(const options of [{timeout:true},{badReceipt:{chat_type:'group'}}]){
  const {run,desk,id,q,events,calls}=await setup(t,options);
  await assert.rejects(run());q.recover();await assert.rejects(run());
  assert.equal(q.find(id).state,'hold');await desk.offer();
  assert.equal(events.length,1);assert.equal(calls.length,2);
 }
});
