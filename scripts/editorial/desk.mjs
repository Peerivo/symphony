import {caption,digest,picture} from '../telegram/card.mjs';

export const service='svc-istina-symphony';
export const destination='@caucasus_mauntains';
const positive=n=>Number.isSafeInteger(n)&&n>0;
const day=86400000;
function check(value){if(!value)throw Error('invalid editorial operation')}
const proof=(jpeg,html)=>digest(destination,'\0',jpeg,'\0',html);
function review(r){
 let fingerprint=r.data.proof,needsEdit=false;
 if(!fingerprint){
  try{fingerprint=digest(caption(r.data.item))}
  catch(e){
   if(e.message!=='long')throw e;
   // Bind the correction request to the entire draft, including all sources.
   needsEdit=true;
   fingerprint=digest('draft\0',JSON.stringify(r.data.item));
  }
 }
 const revision='v'+r.data.rev+'-'+fingerprint;
 return {revision,request_id:r.id+':'+revision,needsEdit};
}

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
 offer(){
  return this.q.withOfferLock(()=>this.#offer());
 }
 async #offer(){
  const q=this.q,r=q.first('desk_preview')??q.first('ready');
  if(!r)return;
  if(!this.active(r))return q.move(r,'hold');
  const final=r.state==='desk_preview';
  const {question,answer,verses,father}=r.data.item;
  const {revision,request_id,needsEdit}=review(r);
  const instruction=needsEdit?'Подпись длиннее 1024 символов. Передать ответ на сокращение? После правки понадобится новый отбор.':
   final?'Одобрить для ручного размещения именно макет №'+r.data.preview+'? Проверьте фото и подпись. Код '+r.data.proof.slice(0,12):
   'Подготовить макет? Проверьте анонимность, смысл и источники. Для публикации нужно второе решение.';
  let body=[question,answer,verses.map(v=>v.label).join(' · '),father?.label,instruction].filter(Boolean).join('\n\n');
  if(needsEdit&&body.length>2400)body=[question,'Полный текст сохранён у оператора. Заявка '+r.id+'.',instruction].join('\n\n');
  const ttl=Math.min(86400,Math.floor((r.created+30*day-Date.now())/1000));
  const lock=q.move(r,'offering',{destination});
  try{
   check(ttl>=60&&body.length<=2400);
   const event={version:1,service_id:service,request_id,object_id:r.id,
    revision,title:'Симфония · '+(needsEdit?'Сокращение':final?'2/2 · Макет':'1/2 · Отбор')+' · '+destination,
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
  const {revision,request_id,needsEdit}=review(r);
  if(e.request_id!==request_id||e.revision!==revision||e.action_id!==r.data.action)return 'stale';
  const state=e.decision==='reject'?'declined':needsEdit?'desk_edit':r.state==='desk_selection'?'desk_design':'desk_approved';
  this.q.move(r,state,{decision:e.decision_id,exportReady:state==='desk_approved'});
  return state;
 }
 draft(id){
  const row=this.q.find(id);
  check(this.active(row)&&row.state==='desk_edit');
  return row;
 }
 edit(id,answer){
  const row=this.draft(id);
  const item={...row.data.item,answer:answer.trim()};
  caption(item);
  return this.q.move(row,'ready',{item,rev:row.data.rev+1,action:null,control:null,decision:null});
 }
 sync(){
  return this.q.withOfferLock(async()=>{
   this.q.recoverOffers();
   for(const event of await this.notify.pending()){
    if(event.service_id!==service)continue;
    this.decide(event);
    await this.notify.ack(event.decision_id);
   }
   this.q.clean();
   return this.#offer();
  });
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
  return this.checkedAsset(this.q.find(id),state);
 }
 checkedAsset(r,state){
  check(this.active(r)&&r.state===state&&r.data.destination===destination);
  const photo=Buffer.from(r.data.photo,'base64'),html=r.data.html;
  check(html===caption(r.data.item)&&proof(photo,html)===r.data.proof);
  return {photo,html,proof:r.data.proof,destination};
 }
 // Private owner photo receipt is recorded only by the local operator.
 preview(id,receipt){
  const row=this.q.find(id);
  const asset=this.checkedAsset(row,'desk_layout');
  check(receipt.proof===asset.proof&&positive(receipt.message_id));
  check(receipt.message_id!==row.data.previousPreview);
  check(!this.q.db.prepare("select id from proposals where json_extract(data,'$.preview')=?").get(receipt.message_id));
  return this.q.move(row,'desk_preview',{preview:receipt.message_id});
 }
 // Consume the same approved revision that was checked, before exposing bytes.
 // A crash or partial file write requires reconciliation, never another export.
 takeExport(id){
  const row=this.q.find(id);
  const asset=this.checkedAsset(row,'desk_approved');
  this.q.move(row,'desk_exported',{exportReady:false});
  return asset;
 }
 confirm(id,expected,messageId){
  check(positive(messageId)&&/^[a-f0-9]{64}$/.test(expected));
  const q=this.q;
  q.db.exec('BEGIN IMMEDIATE');
  try{
   const row=q.find(id);
   check(row?.data.destination===destination&&row.data.proof===expected);
   // Recording a known receipt is still necessary after consent has expired.
   if(row.state==='published')check(row.data.sent===messageId);
   else{
    check(row.state==='desk_exported');
    check(!q.db.prepare("select 1 from proposals where state='published' "+
     "and json_extract(data,'$.destination')=? and json_extract(data,'$.sent')=?").get(destination,messageId));
    q.move(row,'published',{sent:messageId,photo:null});
   }
   q.db.exec('COMMIT');
  }catch(e){q.db.exec('ROLLBACK');throw e}
 }
 // Explicit single operator action. No background publication on approval.
 async publish(id,expected,publisher){
  const row=this.q.find(id);
  const asset=this.checkedAsset(row,'desk_approved');
  check(expected===asset.proof);
  const lock=this.q.move(row,'publishing');
  try{
   const result=await publisher(asset);
   check(positive(result.message_id)&&result.destination===destination);
   return this.q.move(lock,'published',{sent:result.message_id,photo:null});
  }catch(e){this.q.move(lock,'unknown');throw e}
 }
}
