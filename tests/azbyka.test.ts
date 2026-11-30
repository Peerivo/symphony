import test from "node:test";
import assert from "node:assert/strict";
import {parseAzbyka} from "../lib/azbyka-parser";
import {createAzbykaProvider} from "../lib/azbyka-provider";
import {azbykaReferences,withAzbyka,rankCommentary} from "../lib/federated-research";
import {selectModelEvidence,synthesize} from "../lib/answer";
const url="https://azbyka.ru/biblia/in/?Jn.5:4=",work="https://azbyka.ru/otechnik/test/work";
const stamp="2026-11-30T00:00:00Z";
const html=`<html><head><link rel="canonical" href="https://azbyka.ru/biblia/in/?Jn.5:4"></head><body><main class="interpret-layout"><div class="interpretation"><h2 id="author-one">Автор &amp; имя<span class="favorite">SECRET</span></h2><div class="interp-content"><p>Синтетическое толкование о купальне и исцелении. <em>Точный фрагмент.</em><script>SECRET</script></p><p>Другой синтетический фрагмент про воду и покаяние.</p></div><p><a class="interp-src__link" href="${work}">Тестовый труд</a></p></div><div class="interpretation"><h2 id="author-two">Другой автор</h2><div class="interp-content"><p>Неподтверждённый текст, который нельзя передавать.</p></div><a class="interp-src__link" href="https://evil.invalid/work">Чужая ссылка</a></div></main></body></html>`;
const grant={workUrl:work,rightsEvidence:"Synthetic test permission",display:true,model:true};
test("canonical page and author-scoped rights, never persist or expose unapproved text",()=>{
 const m=parseAzbyka(html,url,"John.5.4",[],stamp)!;
 assert.equal(m.authors.length,2);assert.equal(m.authors[0].name,"Автор & имя");assert.equal(m.authors[1].workUrl,null);
 assert.deepEqual(m.evidence,[]);assert.ok(!JSON.stringify(m).includes("Неподтверждённый текст"));
 const p=parseAzbyka(html,url,"John.5.4",[grant],stamp)!;
 assert.equal(p.evidence.length,2);assert.ok(p.evidence.every(e=>e.modelEligible===true&&e.attribution==="Автор & имя"&&!e.text.includes("SECRET")));
 assert.equal(parseAzbyka(html,url.replace("5:4","5:5"),"John.5.5",[grant],stamp),null);
 assert.equal(parseAzbyka(html.replace("interpret-layout","unknown"),url,"John.5.4",[grant],stamp),null);
 assert.equal(parseAzbyka(html,url,"John.5.4",[{...grant,model:false}],stamp)?.evidence[0].modelEligible,false);
});
test("robots, fixed URLs, cache and upstream limits",async()=>{
 let calls:string[]=[],budget=0;
 const provider=createAzbykaProvider({mode:"metadata",permissions:[grant],budget:async()=>{budget++},fetcher:async(input,init)=>{
  const u=String(input);calls.push(u);assert.equal(init?.redirect,"error");
  return u.endsWith("robots.txt")?new Response("User-agent: *\nAllow: /",{headers:{"content-type":"text/plain"}}):new Response(html,{headers:{"content-type":"text/html"}});
 }});
 assert.equal(await provider("https://evil.invalid"),null);
 assert.equal((await provider("John.5.4"))?.status,"METADATA");
 assert.deepEqual((await provider("John.5.4"))?.evidence,[]);
 assert.equal(calls.length,2);assert.equal(budget,1);
 const denied=createAzbykaProvider({mode:"metadata",permissions:[],budget:async()=>assert.fail("no request budget"),fetcher:async()=>new Response("User-agent: *\nDisallow: /biblia/in/",{headers:{"content-type":"text/plain"}})});
 assert.equal((await denied("John.5.4"))?.status,"ROBOTS_DENIED");
 const limited=createAzbykaProvider({mode:"metadata",permissions:[],budget:async()=>{},fetcher:async()=>new Response("",{status:429})});
 assert.equal((await limited("John.5.4"))?.status,"RATE_LIMITED");
 assert.equal((await limited("John.5.5"))?.status,"RATE_LIMITED");
});
test("reference discovery covers all standard books and uses bounded curated hints",()=>{
 assert.deepEqual(azbykaReferences("Почему только первый исцелялся в Вифезде?",[]).slice(0,2),["John.5.4","John.5.3"]);
 assert.equal(azbykaReferences("Что значит Ин. 5:4?",[])[0],"John.5.4");
 assert.deepEqual(azbykaReferences("Коран 4:171",[]),[]);
 assert.deepEqual(azbykaReferences("Силоамская купальня",[]),[]);
 assert.deepEqual(azbykaReferences("Рим 12:2",[]),["Rom.12.2"]);
 assert.deepEqual(azbykaReferences("Мф 5:44",[]),["Matt.5.44"]);
});
test("fragment deduplication, per-author cap, byte budget and exact source citation",async()=>{
 const p=parseAzbyka(html,url,"John.5.4",[grant],stamp)!;
 const a=p.evidence[0], b=p.evidence[1];
 const candidates=[a,{...a,id:"duplicate"},b,{...b,id:"third",text:"Третий фрагмент того же автора"}];
 assert.equal(rankCommentary("исцеление купальня",candidates).length,2);
 let calls=0;
 const provider=async(osis:string)=>{calls++;return {osis,url,status:"TEXT_PERMITTED" as const,authors:p.authors,evidence:candidates,retrievedAt:stamp}};
 const pack=await withAzbyka({evidence:[]},"Почему в Вифезде исцеление?","compact",provider);
 assert.equal(calls,1);assert.equal(pack.azbyka.selectedFragments,2);assert.ok(pack.azbyka.unfetched.length>0);
 const huge=Array.from({length:24},(_,i)=>({...a,id:"big"+i,text:"А".repeat(900)}));
 const chosen=selectModelEvidence("Вопрос",huge,[],3000);
 assert.ok(chosen.selected.length<huge.length&&chosen.selected.length>0);
 assert.ok(Buffer.byteLength(JSON.stringify(chosen.input),"utf8")<=3000);
 const noPermission=await synthesize("Вопрос",[{...a,modelEligible:false}],async()=>assert.fail("no model call"),[],3000);
 assert.equal(noPermission.status,"INSUFFICIENT_EVIDENCE");
 const answer=await synthesize("Вопрос",[a,b],async(input)=>{
  assert.ok(Buffer.byteLength(JSON.stringify(input),"utf8")<=3000);
  assert.equal(input.evidence[0].attribution,a.attribution);
  return {statements:[{text:"Синтетический вывод",citations:[{evidenceId:a.id,quote:a.text}]}]};
 },[],3000);
 assert.equal(answer.status,"DRAFT_AI");
});
