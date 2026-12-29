import {DatabaseSync} from "node:sqlite";
import {randomBytes} from "node:crypto";
import {caption,digest} from "./card.mjs";
const day=86400000;
export class Queue{
 constructor(file){
  this.db=new DatabaseSync(file);
  this.db.exec("PRAGMA busy_timeout=3000; PRAGMA synchronous=FULL; PRAGMA secure_delete=ON;"+
   "CREATE TABLE IF NOT EXISTS proposals(id TEXT PRIMARY KEY,hash TEXT UNIQUE,created INTEGER,state TEXT,seq INTEGER,data TEXT);"+
   "CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY,v TEXT)");
  // The old exporter left no trace. Quarantine pre-upgrade approvals before
  // cleanup, export or publication, including those whose files are gone.
  this.db.exec("update proposals set state='desk_exported',seq=seq+1 "+
   "where state='desk_approved' and json_extract(data,'$.exportReady') is null");
 }
 close(){this.db.close()}
 get(k){return this.db.prepare("select v from settings where k=?").get(k)?.v}
 put(k,v){this.db.prepare("insert or replace into settings values(?,?)").run(k,String(v))}
 read(row){
  if(!row)return;
  return {id:row.id,state:row.state,seq:row.seq,created:row.created,data:JSON.parse(row.data)};
 }
 find(id){return this.read(this.db.prepare("select * from proposals where id=?").get(id))}
 first(state){return this.read(this.db.prepare("select * from proposals where state=? order by created,rowid limit 1").get(state))}
 add({item,version}){
  if(version!=="selection-1"||typeof item?.question!=="string"||!item.question.trim()||item.question.length>300)throw Error("consent");
  if(item.answer){
   try{caption(item)}catch(e){if(e.message!=="long")throw e}
  }
  const hash=digest(item.question.toLowerCase().replace(/[\s?]+/gu," ").trim());
  const prev=this.db.prepare("select id from proposals where hash=?").get(hash);
  if(prev)return prev.id;
  const now=Date.now();
  if(this.db.prepare("select count(*) as n from proposals where created>?").get(now-day).n>=60)throw Error("budget");
  const id=randomBytes(9).toString("hex");
  this.db.prepare("insert into proposals values(?,?,?,?,0,?)").run(id,hash,now,item.answer?"ready":"pending",JSON.stringify({item,version,rev:0}));
  return id;
 }
 move(row,state,patch={}){
  const next=JSON.stringify({...row.data,...patch});
  const changes=this.db.prepare("update proposals set state=?,seq=seq+1,data=? where id=? and seq=? and state=?")
   .run(state,next,row.id,row.seq,row.state).changes;
  if(!changes)throw Error("stale");
  return this.find(row.id);
 }
 claim(){
  const row=this.first("rewrite")??this.first("pending");
  if(!row)return;
  const lease=this.move(row,"writing",{since:Date.now(),attempt:(row.data.attempt||0)+1});
  return {id:row.id,seq:lease.seq,question:row.data.item.question,revision:!!row.data.revision};
 }
 finish({id,seq,item}){
  const r=this.find(id);
  if(r?.state!=="writing"||seq!==r.seq)throw Error("stale");
  if(!item||item.question!==r.data.item.question||!item.answer||!item.verses?.length){
   this.move(r,r.data.revision?"fallback":r.data.attempt>=3?"insufficient":"pending");return;
  }
  try{caption(item)}catch(e){if(e.message!=="long")throw e}
  if(r.data.revision){
   this.move(r,"revised",{item,revision:false});return;
  }
  this.move(r,"ready",{item});
 }
 clean(){
  this.db.prepare("delete from proposals where created<? and state not in ('published','publishing','unknown','desk_exported')").run(Date.now()-30*day);
  for(const x of this.db.prepare("select * from proposals where state='writing'").all()){
   const row=this.read(x);
   if(row.data.since<Date.now()-15*60000)this.move(row,row.data.revision?"fallback":row.data.attempt>=3?"insufficient":"pending");
  }
 }
 // An OS-backed lock outlives awaits but is released on process death. Use
 // a separate SQLite file so intake/withdrawal can still write selection.db.
 async withOfferLock(run){
  if(this.offerBusy)return;
  const file=this.db.location();
  const lock=file?new DatabaseSync(file+'.offers'):null;
  try{
   try{lock?.exec('BEGIN IMMEDIATE')}
   catch(e){if(e.errcode===5)return;throw e} // another live operator
   this.offerBusy=true;
   return await run();
  }finally{this.offerBusy=false;lock?.close()}
 }
 recoverOffers(){
  this.db.exec("update proposals set state='hold',seq=seq+1 where state='offering'");
 }
 recover({offers=true}={}){
  // Never send a second copy automatically after a crash or network ambiguity.
  this.db.exec("update proposals set state='unknown',seq=seq+1 where state='publishing';"+
   "update proposals set state='hold',seq=seq+1 where state in ('rendering','prompting')");
  if(offers)this.recoverOffers();
  this.clean();
 }
}
