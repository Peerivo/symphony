import test from 'node:test';
import assert from 'node:assert/strict';
import {Queue} from '../scripts/telegram/queue.mjs';
import {Desk,ownerNotify,destination,service} from '../scripts/editorial/desk.mjs';
import {digest} from '../scripts/telegram/card.mjs';

function rig(t){
 const q=new Queue(':memory:');t.after(()=>q.close());
 const id=q.add({version:'selection-1',item:{question:'Как научиться прощать?',answer:'Проверка оформления.',
  verses:[{url:'https://azbyka.ru/biblia/?Mt.6:14',label:'Мф. 6:14'}]}});
 const events=[],seen=[],pending=[],acks=[];
 const notify=ownerNotify('a'.repeat(48),async(url,params)=>{
  const path=url.split('/').pop();
  assert.ok(url.startsWith('http://127.0.0.1:8796/v1/owner/'));
  assert.equal(params.redirect,'error');
  seen.push(path);
  const body=params.body&&JSON.parse(params.body);
  if(path==='notifications'){
   assert.deepEqual(body.actions,['approve','reject']);assert.equal(body.service_id,service);
   assert.ok(body.request_id.length<=120&&body.body.length<=2400);
   const action_id=digest(body.request_id).slice(0,32);
   events.push({...body,action_id,decision:'approve',decision_id:digest(JSON.stringify([1,action_id]))});
   return Response.json({ok:true,recipients:1,action_id,message_id:events.length});
  }
  if(path==='ack'){acks.push(body.decision_id);return Response.json({ok:true})}
  assert.equal(path,'decisions');return Response.json({ok:true,decisions:pending});
 });
 const desk=new Desk(q,notify);
 return {desk,q,id,events,seen,pending,acks};
}

test('one owner inbox, two decisions, exact approved bytes, duplicate clicks ignored',async t=>{
 const {id,desk,q,events,acks,pending}=rig(t);
 await Promise.all([desk.offer(),desk.offer()]);assert.equal(events.length,1);
 pending.push({...events[0],service_id:'good-thoughts'},events[0]);
 await desk.sync();assert.deepEqual(acks,[events[0].decision_id]);
 assert.equal(q.find(id).state,'desk_design');
 const r=await desk.design(id);
 const asset=desk.asset(id,'desk_layout');
 assert.ok(asset.photo.length>8000);
 assert.throws(()=>desk.preview(id,{proof:'wrong',message_id:7}));
 desk.preview(id,{proof:r.data.proof,message_id:7});
 await desk.offer();assert.equal(events.length,2);
 await assert.rejects(desk.publish(id,asset.proof,()=>assert.fail()));
 assert.equal(desk.decide(events[0]),'stale');
 assert.equal(desk.decide(events[1]),'desk_approved');
 assert.equal(desk.decide(events[1]),'stale');
 await assert.rejects(desk.publish(id,'wrong',()=>assert.fail()));
 let sends=0;
 const send=async supplied=>{sends++;assert.deepEqual(asset,supplied);return {destination,message_id:10}};
 await Promise.allSettled([desk.publish(id,asset.proof,send),desk.publish(id,asset.proof,send)]);
 assert.equal(sends,1);assert.equal(q.find(id).state,'published');
});
test('new layout invalidates earlier buttons, withdrawal invalidates second approval',async t=>{
 const {id,desk,q,events}=rig(t);
 await desk.offer();desk.decide(events[0]);
 for(const message_id of [3,4]){
  const r=await desk.design(id);desk.preview(id,{proof:r.data.proof,message_id});await desk.offer();
 }
 assert.equal(desk.decide(events[1]),'stale');
 assert.notEqual(events[1].revision,events[2].revision);
 q.move(q.find(id),'withdrawn',{item:null,photo:null,html:null});
 assert.equal(desk.decide(events[2]),'stale');
 assert.throws(()=>desk.asset(id,'desk_approved'));
});
test('rejection at either step and wrong scope cannot authorize a post',async t=>{
 for(const final of [false,true]){
  const {id,desk,events}=rig(t);await desk.offer();
  assert.throws(()=>desk.decide({...events[0],service_id:'good-thoughts'}));
  if(final){
   desk.decide(events[0]);const row=await desk.design(id);
   desk.preview(id,{proof:row.data.proof,message_id:8});await desk.offer();
  }
  assert.equal(desk.decide({...events.at(-1),decision:'reject'}),'declined');
  await assert.rejects(desk.publish(id,'',()=>assert.fail()));
 }
});
test('notify timeout goes on hold, publisher timeout stays unknown after recovery',async t=>{
 const a=rig(t);a.desk.notify.send=async()=>{throw Error('timeout')};
 await assert.rejects(a.desk.offer());assert.equal(a.q.find(a.id).state,'hold');
 const {desk,q,id,events}=rig(t);await desk.offer();desk.decide(events[0]);
 const {data:{proof}}=await desk.design(id);desk.preview(id,{proof,message_id:8});await desk.offer();
 desk.decide(events[1]);await assert.rejects(desk.publish(id,proof,async()=>{throw Error('timeout')}));
 q.recover();assert.equal(q.find(id).state,'unknown');
 await assert.rejects(desk.publish(id,proof,()=>assert.fail()));
});
