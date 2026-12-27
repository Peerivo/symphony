import test from "node:test";
import assert from "node:assert/strict";
import {generalQuestion,selection,nominate} from "../lib/channel-selection";
import {selectionWriter} from "../scripts/selection-writer";
const body={phase:"selection",version:"selection-1",agreed:true,query:"Как справиться с тревогой о будущем?"};
test("channel proposal requires fresh consent and server-resolved content",async()=>{
 const x=selection(body);
 assert.equal(x.item.question,body.query);
 assert.ok("verses" in x.item&&x.item.verses.every(v=>v.url.startsWith("https://azbyka.ru/")));
 assert.ok("father" in x.item&&x.item.father?.label);
 for(const b of [{...body,answer:"injected"},{...body,agreed:false},{...body,version:"old"},{...body,query:"Еф. 5:18"}])assert.throws(()=>selection(b));
 await assert.rejects(nominate(body),/offline/);
});
test("general proposals require a separate neutral formulation",()=>{
 for(const q of ["Меня зовут Иван","Как помочь мне с проблемой?","Как найти Антона?","Кто живёт в доме 18?","Можно ли @name?","Почему звонят +79999999999?","Как открыть https://example.com?"])assert.equal(generalQuestion(q),null);
 assert.equal(generalQuestion("Что такое смирение?"),"Что такое смирение?");
});
test("opt-in writer declines personal details and does not invent an answer",async()=>{
 let planned=0,answered=0;
 for(const question of ["Как помочь мне с проблемой?","Что такое смирение?"]){
  const sends:string[]=[];
  await selectionWriter("a".repeat(64),async()=>{planned++;return {references:[],themes:[],queries:[]}},async()=>{answered++;return null},async()=>{},async(url,init)=>{
   sends.push(String(url));
   if(String(url).endsWith("claim"))return Response.json({question,id:"a",seq:1});
   assert.deepEqual(JSON.parse(String(init?.body)),{id:"a",seq:1,item:null});
   return Response.json({});
  });
  assert.equal(sends.length,2);
 }
 assert.equal(planned,1);assert.equal(answered,0);
});
test("writer synthesizes a fresh supported revision, never sends editor notes",async()=>{
 const question=body.query;
 let finished:any=null;
 let slots=0;
 await selectionWriter("a".repeat(64),async()=>({references:["Matt.6.34"],themes:[],queries:[]}),async input=>{
   assert.match(input.question,/Для новой редакции/);
   assert.doesNotMatch(JSON.stringify(input),/private-marker/);
   const v=input.evidence.find(e=>e.id==="synodal:Matt.6.34")!;
   return {statements:[{text:"Христос учит не переносить завтрашнюю заботу в сегодняшний день.",citations:[{evidenceId:v.id,quote:v.text}]}]};
 },async()=>{slots++},async(url,init)=>{
   if(String(url).endsWith("claim"))return Response.json({question,id:"a",seq:3,revision:true,notes:"private-marker"});
   finished=JSON.parse(String(init?.body));return Response.json({});
 });
 assert.equal(slots,2);
 assert.equal(finished.item?.question,question);
 assert.equal(finished.item?.verses[0].label,"Мф. 6:34");
});
