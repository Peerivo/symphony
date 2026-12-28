import {caption,digest,picture} from '../telegram/card.mjs';

export const service='svc-istina-symphony';
export const destination='@caucasus_mauntains';
const positive=n=>Number.isSafeInteger(n)&&n>0;
const day=86400000;
function check(value){if(!value)throw Error('invalid editorial operation')}
const proof=(jpeg,html)=>digest(destination,'\0',jpeg,'\0',html);
const revision=r=>'v'+r.data.rev+'-'+(r.data.proof??digest(caption(r.data.item)));
const request=r=>r.id+':'+revision(r);

export function ownerNotify(token,fetcher=fetch){
 check(/^[A-Za-z0-9_-]{32,128}$/.test(token));
 async function call(path,body){
  const res=await fetcher('http://127.0.0.1:8796/v1/owner/'+path,{
   method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(15000),
   headers:{authorization:'Bearer '+token,'content-type':'application/json'},
   ...(body?{body:JSON.stringify(body)}:{})
  });
  check(res.status===200);const data=await res.json();check(data?.ok===true);return data;
 }
 return {send:event=>call('notifications',event),
  pending:async()=>{const {decisions}=await call('decisions');check(Array.isArray(decisions)&&decisions.length<=100);return decisions},
  ack:decision_id=>call('decisions/ack',{decision_id})};
}

// Shared owner inbox, isolated Symphony state. Never poll the Telegram bot or
// read the private Good Thoughts database. The legacy poller stays stopped.
export class Desk{
 constructor(queue,notify){this.q=queue;this.notify=notify}
 active(r){
  return r?.data.version==='selection-1'&&r.created+30*day>Date.now()&&
   r.data.item?.answer&&(!r.data.destination||r.data.destination===destination);
 }
 async offer(){
  const q=this.q,r=q.first('desk_preview')??q.first('ready');
  if(!r)return;
  if(!this.active(r))return q.move(r,'hold');
  const final=r.state==='desk_preview';
  const {question,answer,verses,father}=r.data.item;
  const instruction=final?'Одобрить для ручного размещения именно макет №'+r.data.preview+'? Проверьте фото и подпись. Код '+r.data.proof.slice(0,12):
   'Подготовить макет? Проверьте анонимность, смысл и источники. Для публикации нужно второе решение.';
  const body=[question,answer,verses.map(v=>v.label).join(' · '),father?.label,instruction].filter(Boolean).join('\n\n');
  const ttl=Math.min(86400,Math.floor((r.created+30*day-Date.now())/1000));
  const lock=q.move(r,'offering',{destination});
  try{
   check(ttl>=60&&body.length<=2400);
   const event={version:1,service_id:service,request_id:request(r),object_id:r.id,
    revision:revision(r),title:'Симфония · '+(final?'2/2 · Макет':'1/2 · Отбор')+' · '+destination,
    body,actions:['approve','reject'],ttl_seconds:ttl};
   const a=await this.notify.send(event);
   check(a.ok===true&&a.recipients===1&&positive(a.message_id)&&/^[a-f0-9]{32}$/.test(a.action_id));
   return q.move(lock,final?'desk_final':'desk_selection',{action:a.action_id,control:a.message_id});
  }catch(e){
   if(q.find(r.id)?.seq===lock.seq)q.move(lock,'hold');
   throw e;
  }
 }
 decide(e){
  check(e.version===1&&e.service_id===service&&['approve','reject'].includes(e.decision)&&
   /^[a-f0-9]{32}$/.test(e.action_id)&&e.decision_id===digest(JSON.stringify([1,e.action_id])));
  const r=this.q.find(e.object_id);
  if(!r||!this.active(r)||!['desk_selection','desk_final'].includes(r.state))return 'stale';
  if(e.request_id!==request(r)||e.revision!==revision(r)||e.action_id!==r.data.action)return 'stale';
  const state=e.decision==='reject'?'declined':r.state==='desk_selection'?'desk_design':'desk_approved';
  this.q.move(r,state,{decision:e.decision_id});
  return state;
 }
 async sync(){
  for(const event of await this.notify.pending()){
   if(event.service_id!==service)continue;
   this.decide(event);
   await this.notify.ack(event.decision_id);
  }
  this.q.clean();
  return this.offer();
 }
 // Keep the exact photo and HTML together. A revised proof invalidates old decisions.
 async design(id,jpeg){
  const r=this.q.find(id);
  check(this.active(r)&&['desk_design','desk_layout','desk_preview','desk_final','desk_approved'].includes(r.state));
  const html=caption(r.data.item);
  const bytes=jpeg?Buffer.from(jpeg):await picture(r.data.item,r.data.rev+1);
  check(bytes.length>=4&&bytes.length<=10000000&&bytes.readUInt16BE()===0xffd8&&bytes.readUInt16BE(bytes.length-2)===0xffd9);
  return this.q.move(r,'desk_layout',{proof:proof(bytes,html),html,photo:bytes.toString('base64'),
   previousPreview:r.data.preview??r.data.previousPreview??null,preview:null,rev:r.data.rev+1,action:null,decision:null});
 }
 asset(id,state){
  const r=this.q.find(id);
  check(this.active(r)&&r.state===state&&r.data.destination===destination);
  const photo=Buffer.from(r.data.photo,'base64'),html=r.data.html;
  check(html===caption(r.data.item)&&proof(photo,html)===r.data.proof);
  return {photo,html,proof:r.data.proof,destination};
 }
 // Private owner photo receipt is recorded only by the local operator.
 preview(id,receipt){
  const asset=this.asset(id,'desk_layout');
  check(receipt.proof===asset.proof&&positive(receipt.message_id));
  check(receipt.message_id!==this.q.find(id).data.previousPreview);
  check(!this.q.db.prepare("select id from proposals where json_extract(data,'$.preview')=?").get(receipt.message_id));
  return this.q.move(this.q.find(id),'desk_preview',{preview:receipt.message_id});
 }
 // Explicit single operator action. No background publication on approval.
 async publish(id,expected,publisher){
  const asset=this.asset(id,'desk_approved');
  check(expected===asset.proof);
  const lock=this.q.move(this.q.find(id),'publishing');
  try{
   const result=await publisher(asset);
   check(positive(result.message_id)&&result.destination===destination);
   return this.q.move(lock,'published',{sent:result.message_id,photo:null});
  }catch(e){this.q.move(lock,'unknown');throw e}
 }
}
