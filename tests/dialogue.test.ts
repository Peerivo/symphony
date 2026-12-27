import test from "node:test";
import assert from "node:assert/strict";
import {prepareDialogue,dialogueSearch,rerank} from "../lib/dialogue-search";
import {safetySignal} from "../lib/dialogue-topics";
import {indexedVerse,indexedEvidence} from "../lib/scripture-index";
import {publicSearch} from "../lib/public-search";
import {validateSynthesis} from "../lib/answer";
import {POST} from "../app/api/public-search/route";

const prayer="Зачем молиться, если Бог и так всё знает?";
const api=(body:unknown)=>POST(new Request("http://localhost/api/public-search",{method:"POST",headers:{origin:"http://localhost","content-type":"application/json"},body:JSON.stringify(body)}));
test("offline explanations identify sources separately from synthesis and commentary",async()=>{
 for(const [question,id,anchor] of [[prayer,"prayer","Matt.6.8"],["Почему Бог меня оставил?","lament","Ps.21.2"],
  ["Почему Бог оставил Христа на кресте?","cross","Matt.27.46"],["Почему христиане поклоняются иконам?","icons","Matt.4.10"]]){
  const r=await dialogueSearch(question,[],{SYMPHONY_LOCAL_VECTORS:"true"},async()=>assert.fail("offline"));
  assert.equal(r?.plan?.topics[0],id);assert.equal(r?.scripture[0].osis,anchor);
  assert.ok(r?.answer?.text&&r.plan?.notes[0].url.startsWith("https://azbyka.ru/otechnik/"));
  for(const s of r.plan.sections){
   for(const ref of s.refs)assert.equal(r.scripture.find(x=>x.osis===ref)?.text,indexedVerse(ref)?.text);
  }
 }
});
test("distress is not automatically a crisis and immediate safety precedes provider consent",async()=>{
 assert.ok(!safetySignal("Почему Бог меня оставил?"));
 assert.ok(!safetySignal("Не хочу жить в этом городе"));
 assert.ok(!safetySignal("Я не хочу умереть"));
 const q="Мне страшно. Бог меня оставил, я не хочу больше жить.";
 const data=await (await api({query:q,consent:true})).json();
 assert.equal(data.safety,true);assert.equal(data.scripture.length,0);
 assert.ok(!data.channelCard&&!data.aiAnswer);
});
test("follow-up inherits only trusted addresses, explicit topic resets them",async()=>{
 const previousReferences=["Matt.6.8","Matt.6.9"];
 const ask=async(query:string)=>(await api({query,previousReferences})).json();
 assert.equal((await ask("А что говорят святые отцы?")).directNotes[0].record,61884);
 assert.equal((await ask("А если Он не отвечает?")).plan.topics[0],"unanswered");
 assert.equal((await ask("Ин. 3:16")).scripture[0].osis,"John.3.16");
 assert.equal((await ask("Покажи контекст стиха")).scripture[0].osis,"Matt.6.6");
 assert.equal((await api({query:prayer,previousReferences:["Fake.1.1"]})).status,400);
 assert.equal((await api({query:prayer,previousReferences,consent:true})).status,400);
});
test("two questions get two readings, a partial match cannot silently answer both",()=>{
 const mixed=prepareDialogue(prayer+" Почему христиане поклоняются иконам?");
 assert.deepEqual(mixed?.plan?.topics,["prayer","icons"]);
 assert.equal(prepareDialogue(prayer+" Когда возникла письменность?")?.answer,null);
 for(const q of ["Зачем молиться, если Бог не знает будущего?","Какую икону купить?","Муж меня оставил, где Бог?"])assert.ok(!prepareDialogue(q)?.plan);
});
test("comparative resources remain distinct and explicit scripture quotations stay pinned",()=>{
 const r=prepareDialogue("Я мусульманин, почему вы верите в Троицу?");
 assert.ok(r?.plan?.comparison.some(c=>c.id==="quran:4:171"));
 assert.equal(prepareDialogue("Коран 4:171")?.comparative?.status,"ORIGINAL_AVAILABLE");
 assert.equal(prepareDialogue("Бухари 3443")?.comparative?.status,"LINK_ONLY");
 assert.equal(prepareDialogue("Ибо так возлюбил Бог мир")?.scripture[0].osis,"John.3.16");
});
test("an invented embedded quotation cannot hide behind an authentic citation",()=>{
 const e=indexedEvidence("John.3.16")!;
 const check=(text:string)=>validateSynthesis({statements:[{text,citations:[{evidenceId:e.id,quote:e.text.slice(0,20)}]}]},[e]);
 assert.equal(check("Написано «Счастье обещано всем уже завтра»"),null);
 assert.ok(check("Слова «"+e.text.slice(0,20)+"»"));
});
test("question vectors cannot replace exact or archived sources",()=>{
 const b=publicSearch("Как научиться прощению ближних?")!;
 const raw={questions:[{score:.99,exact:true,editorial:null,refs:["Eph.4.32"]}],verses:[],contextual:[],fathers:[]};
 assert.deepEqual(rerank(b,raw).scripture.map(v=>v.osis),["Eph.4.32"]);
 assert.equal(rerank(b,{...raw,contextual:[["Unknown",2]]}),b);
});
test("an arbitrary query uses one replaceable model only after consent and returns the verified span",async()=>{
 const original={...process.env},fetch=globalThis.fetch;
 const env={SYMPHONY_LOCAL_VECTORS:"false",SYMPHONY_AI_ENABLED:"true",SYMPHONY_PUBLIC_AI_ENABLED:"true",SYMPHONY_AI_ENDPOINT:"https://model.invalid/v1/chat/completions",SYMPHONY_AI_ALLOWED_ORIGIN:"https://model.invalid",SYMPHONY_AI_API_KEY:"fixture",SYMPHONY_AI_MODEL:"other-provider"};
 try{
  Object.assign(process.env,env);delete process.env.CREDENTIALS_DIRECTORY;
  let calls=0;
  globalThis.fetch=async(_,init)=>{
   calls++;
   const {messages}=JSON.parse(String(init?.body));
   const e=JSON.parse(messages[1].content).evidence[0];
   const content=JSON.stringify({statements:[{text:"Христос призывает заботиться о голодных.",citations:[{evidenceId:e.id,quote:e.text.slice(0,30)}]}]});
   return Response.json({choices:[{message:{content}}]});
  };
  const query="Как понимать Мф. 25:35 сегодня?",phase="explain";
  assert.equal((await api({query,phase})).status,400);
  const local=await (await api({query})).json();
  assert.equal(calls,0);
  const r=await (await api({query,phase,consent:true})).json();
  assert.equal(calls,1);assert.equal(r.aiStatus,"DRAFT_AI");
  assert.equal(r.aiAnswer.statements[0].sources[0].quote,local.scripture[0].text.slice(0,30));
  await api({query:"Я хочу умереть",phase,consent:true});
  assert.equal(calls,1);
 }finally{
  globalThis.fetch=fetch;
  for(const k of Object.keys(env).concat("CREDENTIALS_DIRECTORY")){
   if(original[k]===undefined)delete process.env[k];else process.env[k]=original[k];
  }
 }
});
test("spiritual search, a personal experience and the words on the cross are distinct",()=>{
 assert.equal(prepareDialogue("Как мне найти Бога, если я сомневаюсь?")?.plan?.topics[0],"seeking");
 assert.equal(prepareDialogue("Я христианин, почему Бог меня оставил?")?.plan?.topics[0],"lament");
 assert.equal(prepareDialogue("Как простить обидчика")?.answer?.text,publicSearch("Как простить обидчика")?.answer?.text);
});
test("a cluster of question variants cannot displace multiple initial top-five verses",()=>{
 const b=publicSearch("Как научиться прощению ближних?")!;
 const local=["Luke.6.27","Luke.6.28","Luke.6.29","Luke.6.30","Luke.6.31"];
 const base={...b,choices:[],relatedQuestion:null,scripture:local.map(r=>({...indexedEvidence(r)!,label:r,verseUrl:"/"})),status:"FOUND" as const};
 const raw={questions:[{score:.90,exact:false,editorial:null,refs:["Luke.6.32","Luke.6.33","Luke.6.26"]}],verses:[],contextual:[],fathers:[]};
 const out=rerank(base,raw).scripture.map(v=>v.osis!);
 assert.equal(out[0],local[0]);
 assert.equal(out.slice(0,5).filter(r=>local.includes(r)).length,4);
 assert.ok(out.includes("Luke.6.33"));
});
