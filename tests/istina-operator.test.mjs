import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync,writeFileSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn,spawnSync} from 'node:child_process';
import {Queue} from '../scripts/telegram/queue.mjs';
import {caption,digest} from '../scripts/telegram/card.mjs';
import {Desk} from '../scripts/editorial/desk.mjs';

const item={question:'Как простить обиду?',answer:'Проверка редакции.',
 verses:[{url:'https://azbyka.ru/biblia/?Mt.6:14',label:'Мф. 6:14'}]};
const sample={version:'selection-1',item};
const operator=fileURLToPath(new URL('../scripts/editorial/operator.mjs',import.meta.url));
const manage=fileURLToPath(new URL('../scripts/telegram/manage.mjs',import.meta.url));

function setup(t){
 const dir=mkdtempSync(join(tmpdir(),'istina-'));
 const db=join(dir,'selection.db');
 const q=new Queue(db);
 t.after(()=>{q.close();rmSync(dir,{recursive:true,force:true})});
 const events=[];
 const desk=new Desk(q,{send:async event=>{
  assert.ok(event.body.length<=2400);
  const action_id=digest(event.request_id).slice(0,32);
  events.push({...event,action_id,decision:'approve',decision_id:digest(JSON.stringify([1,action_id]))});
  return {ok:true,action_id,message_id:events.length,recipients:1};
 }});
 function cli(args,{script=operator,fail=false,preload,env={}}={}){
  const r=spawnSync(process.execPath,[...(preload?['--import',preload]:[]),script,...args],{
   env:{STATE_DIRECTORY:dir,CREDENTIALS_DIRECTORY:dir,...env},encoding:'utf8',timeout:12000});
  assert.ifError(r.error);
  assert.equal(r.status,fail?1:0,r.stderr||args[0]+' should fail');
  return r.stdout;
 }
 async function layout(id,preview=42){
  await desk.offer();
  assert.equal(desk.decide(events.at(-1)),'desk_design');
  const {data:{proof}}=await desk.design(id);
  desk.preview(id,{proof,message_id:preview});
  return proof;
 }
 async function approve(id,preview){
  const proof=await layout(id,preview);
  await desk.offer();
  assert.equal(desk.decide(events.at(-1)),'desk_approved');
  return proof;
 }
 return {dir,q,desk,events,cli,layout,approve};
}

test('manual export consumes approval, survives folder deletion and records the exact channel receipt',async t=>{
 const {q,desk,dir,cli,approve}=setup(t);
 const id=q.add(sample),proof=await approve(id);
 const approved=desk.asset(id,'desk_approved');
 const result=JSON.parse(cli(['export',id]));
 assert.equal(result.proof,proof);
 const path=join(dir,'export-'+id+'-'+proof);
 assert.deepEqual(readFileSync(join(path,'photo.jpg')),approved.photo);
 assert.equal(readFileSync(join(path,'caption.txt'),'utf8'),approved.html);
 rmSync(path,{recursive:true});
 cli(['export',id],{fail:true});
 assert.equal(existsSync(path),false);
 assert.equal(q.find(id).state,'desk_exported');
 assert.ok(cli(['status',id],{script:manage}).includes(proof));
 let calls=0;
 await assert.rejects(desk.publish(id,proof,async()=>{calls++}));
 assert.equal(calls,0);
 for(const args of [['confirm',id,'wrong','800'],['confirm',id,proof,'0'],['confirm',id,proof,'1e2']]){
  cli(args,{fail:true});
 }
 cli(['withdraw',id],{script:manage,fail:true});
 assert.equal(q.find(id).data.sent,undefined);
 q.db.prepare('update proposals set created=1 where id=?').run(id);
 q.recover();
 assert.equal(q.find(id).state,'desk_exported');
 cli(['confirm',id,proof,'800']);
 cli(['confirm',id,proof,'800']);
 cli(['confirm',id,proof,'801'],{fail:true});
 cli(['export',id],{fail:true});
 q.clean();
 const r=q.find(id);
 assert.equal(r.state,'published');
 assert.equal(r.data.sent,800);
 assert.equal(r.data.preview,42);
 assert.equal(r.data.photo,null);
 assert.equal(r.data.proof,proof);
});

test('export before approval is refused and verified absence requires both new decisions',async t=>{
 const {q,cli,approve,desk,events}=setup(t);
 const id=q.add(sample);
 cli(['export',id],{fail:true});
 const proof=await approve(id);
 cli(['confirm',id,proof,'891'],{fail:true});
 cli(['export',id]);
 cli(['reopen',id],{script:manage,fail:true});
 cli(['reopen',id,'verified-absent'],{script:manage});
 assert.equal(q.find(id).state,'ready');
 cli(['export',id],{fail:true});
 cli(['confirm',id,proof,'891'],{fail:true});
 assert.equal(desk.decide(events.at(-1)),'stale');
 await desk.offer();
 assert.equal(q.find(id).state,'desk_selection');
});

test('pre-upgrade approvals may already have been exported and require reconciliation',async t=>{
 const {q,cli,approve}=setup(t);
 const id=q.add(sample),proof=await approve(id);
 q.db.exec("update proposals set data=json_remove(data,'$.exportReady') where state='desk_approved'");
 cli(['export',id],{fail:true});
 cli(['confirm',id,proof,'810']);
 assert.equal(q.find(id).data.sent,810);
});

function sized(length){
 const template=caption({...item,answer:'а'}).replace(/<[^>]+>/g,'').length-1;
 return {...item,answer:'а'.repeat(length-template)};
}
test('1024 visible characters still enter normal review',async t=>{
 const {q,desk,events}=setup(t);
 const id=q.add({...sample,item:sized(1024)});
 await desk.offer();
 assert.equal(desk.decide(events[0]),'desk_design');
 assert.equal(q.find(id).state,'desk_design');
});
for(const [input,length] of [['add',1025],['finish',1025],['finish',3500]]){
 test(input+' with '+length+' characters reaches the owner and needs correction and fresh approval',async t=>{
  const {q,desk,events,cli,dir,approve}=setup(t);
  const original=sized(length);
  const id=q.add({...sample,item:input==='add'?original:{question:item.question}});
  if(input==='finish')q.finish({...q.claim(),item:original});
  const failure=await desk.offer().then(()=>null,e=>e.message);
  assert.equal(failure,null,'accepted draft must not fail with '+failure);
  assert.equal(events.length,1);
  assert.match(events[0].body,/1024/);
  assert.equal(desk.decide(events[0]),'desk_edit');
  await assert.rejects(desk.design(id));
  const file=join(dir,'draft.txt');
  cli(['draft',id,file]);
  assert.equal(readFileSync(file,'utf8'),original.answer);
  cli(['edit',id,file],{fail:true});
  assert.equal(q.find(id).state,'desk_edit');
  writeFileSync(file,'Точный ответ <изменён> & проверен.');
  cli(['edit',id,file]);
  assert.equal(q.find(id).state,'ready');
  assert.deepEqual(q.find(id).data.item,{...item,answer:readFileSync(file,'utf8')});
  assert.equal(desk.decide(events[0]),'stale');
  await approve(id);
  assert.notEqual(events[0].revision,events[1].revision);
  assert.match(events[1].body,/Точный ответ/);
  assert.match(desk.asset(id,'desk_approved').html,/&lt;изменён&gt; &amp;/);
  cli(['edit',id,file],{fail:true});
 });
}

function fakeNotify(dir){
 const preload=join(dir,'notify.mjs');
 writeFileSync(join(dir,'notify-service-token'),'a'.repeat(48));
 writeFileSync(preload,`
  import {appendFileSync} from 'node:fs';
  globalThis.fetch=async url=>{
   if(url==='http://127.0.0.1:8796/v1/owner/decisions')return Response.json({ok:true,decisions:[]});
   if(url!=='http://127.0.0.1:8796/v1/owner/notifications')throw Error('unexpected service');
   appendFileSync(process.env.STATE_DIRECTORY+'/calls','x');
   if(process.env.STOP_IN_NOTIFY)process.exit(79);
   return Response.json({ok:true,action_id:'a'.repeat(32),message_id:123,recipients:1});
  };
 `);
 return preload;
}
for(const stage of ['selection','final']){
 test('restarting sync after an interrupted '+stage+' offer holds it without intake or replay',async t=>{
  const {dir,q,cli,layout}=setup(t);
  const id=q.add(sample);
  if(stage==='final')await layout(id);
  const preload=fakeNotify(dir);
  const interrupted=spawnSync(process.execPath,['--import',preload,operator,'sync'],{
   env:{STATE_DIRECTORY:dir,CREDENTIALS_DIRECTORY:dir,STOP_IN_NOTIFY:'1'},encoding:'utf8',timeout:12000});
  assert.equal(interrupted.status,79,interrupted.stderr);
  assert.equal(q.find(id).state,'offering');
  const next=q.add({...sample,item:{...item,question:'В чём смысл прощения?'}});
  cli(['sync'],{preload});
  cli(['sync'],{preload});
  assert.equal(q.find(id).state,'hold');
  assert.equal(q.find(next).state,'desk_selection');
  assert.equal(readFileSync(join(dir,'calls'),'utf8'),'xx');
  cli(['reopen',id,'verified-absent'],{script:manage});
  assert.equal(q.find(id).state,'ready');
 });
}

test('another sync cannot recover a live offer or block intake while Notify is pending',async t=>{
 const {q,desk,dir,cli}=setup(t);
 const id=q.add(sample);
 const preload=fakeNotify(dir);
 const send=desk.notify.send;
 desk.notify.send=async event=>{
  assert.equal(q.find(id).state,'offering');
  const next=q.add({...sample,item:{...item,question:'В чём смысл прощения?'}});
  cli(['sync'],{preload});
  assert.equal(q.find(next).state,'ready');
  assert.equal(q.find(id).state,'offering');
  return send(event);
 };
 await desk.offer();
 assert.equal(q.find(id).state,'desk_selection');
 assert.equal(existsSync(join(dir,'calls')),false);
});

test('two processes can export only once and a channel message cannot confirm two drafts',async t=>{
 const {q,cli,approve,dir}=setup(t);
 const id=q.add(sample);
 const proof=await approve(id);
 const attempt=()=>new Promise((resolve,reject)=>{
  const child=spawn(process.execPath,[operator,'export',id],{env:{STATE_DIRECTORY:dir},stdio:'ignore',timeout:12000});
  child.on('error',reject);
  child.on('exit',resolve);
 });
 assert.deepEqual((await Promise.all([attempt(),attempt()])).sort(),[0,1]);
 assert.equal(q.find(id).state,'desk_exported');
 cli(['confirm',id,proof,'912']);
 const next=q.add({...sample,item:{...item,question:'В чём смысл прощения?'}});
 const other=await approve(next,43);
 cli(['export',next]);
 cli(['confirm',next,other,'912'],{fail:true});
 assert.equal(q.find(next).state,'desk_exported');
 cli(['confirm',next,other,'913']);
 assert.equal(q.find(next).data.sent,913);
});

test('rejecting a correction cannot trigger an edit or publication',async t=>{
 const {q,desk,events}=setup(t);
 const id=q.add({...sample,item:sized(1025)});
 await desk.offer();
 assert.equal(desk.decide({...events[0],decision:'reject'}),'declined');
 assert.throws(()=>desk.edit(id,'Коротко.'));
 assert.throws(()=>desk.takeExport(id));
 assert.equal(desk.decide(events[0]),'stale');
});
