import {configuredCompactModel,configuredPublicPlanner} from "../lib/model-provider";
import test from "node:test";
import assert from "node:assert/strict";
import {publicSearch,compactPublicAnswer,modelFirstPublicSearch,readPublicModelPlan} from "../lib/public-search";
import {patristicSection} from "../lib/patristic-texts";
test("public search returns exact verse and whole direct reflection",()=>{
 const r=publicSearch("Притч. 3:7")!;
 assert.equal(r.mode,"REFERENCE");assert.equal(r.scripture[0].label,"Притч. 3:7");assert.deepEqual(r.scripture.map(e=>e.osis),["Prov.3.7"]);
 assert.equal(r.directFeofan.find(x=>x.id==="feofan1881-083")?.text,patristicSection("feofan1881-083")?.text);
});
test("public search includes both actual direct authors and does not invent full texts",()=>{
 const r=publicSearch("Пс. 1:1")!;
 assert.ok(r.catalogue.some(c=>c.authorId===133));assert.ok(r.catalogue.some(c=>c.authorId===190));
 assert.ok(r.catalogue.every(c=>c.mode==="LINK_ONLY"&&!Object.hasOwn(c,"text")));
});
test("known questions marked editorial draft and unrelated questions abstain",()=>{
 assert.equal(publicSearch("Как простить обидчика")?.answer?.status,"EDITORIAL_DRAFT");
 assert.equal(publicSearch("Как приготовить пиццу?")?.status,"NO_MATCH");
 assert.equal(publicSearch(" "),null);assert.equal(publicSearch("x".repeat(301)),null);
});

test("compact synthesis uses only eligible real sources and rejects invented citations",async()=>{
 const r=publicSearch("Притч. 3:7")!;
 const a=await compactPublicAnswer(r,async input=>{
  assert.ok(input.evidence.some(e=>e.id.startsWith("patristic:")&&e.text.replace(/\s+/gu," ").includes("Положи в этом предел")));
  const e=input.evidence[0];
  return {statements:[{text:"Краткое объяснение для теста.",citations:[{evidenceId:e.id,quote:e.text.slice(0,20)}]}]};
 });
 assert.equal(a?.status,"DRAFT_AI");
 assert.equal(a?.statements[0].sources[0].label,"Притч. 3:7");
 const b=await compactPublicAnswer(r,async()=>({statements:[{text:"Выдумка",citations:[{evidenceId:"fake",quote:"нет такого текста"}]}]}));
 assert.equal(b?.status,"CITATION_VALIDATION_FAILED");
 let called=false;
 assert.equal(await compactPublicAnswer(publicSearch("Как приготовить пиццу?")!,async()=>{called=true;return {}}),null);
 assert.equal(called,false);
});

test("compound practical intent covers both apostolic authority and conduct",()=>{
 const r=publicSearch("как относиться к людям которые не уважают Апостолов?")!;
 assert.equal(r.focus?.id,"apostolic-respect");
 assert.deepEqual(r.scripture.map(e=>e.osis),["Luke.10.16","2Tim.2.24","2Tim.2.25","John.13.20","1Pet.3.15"]);
 assert.equal(r.answer?.status,"EDITORIAL_DRAFT");
 assert.ok(!publicSearch("Как апостолы относились к людям?")?.focus);
 assert.ok(!publicSearch("Как относиться к людям которые уважают апостолов?")?.focus);
 const p=publicSearch("Как общаться с людьми которые не почитают апостолов?")!;
 assert.equal(p.focus?.id,"apostolic-respect");assert.equal(p.answer,null);
});
test("semantic planner addresses outrank unrelated lexical matches; exact lookup protected",()=>{
 const expansion={queries:[],references:["Luke.10.16","2Tim.2.24"]};
 assert.deepEqual(publicSearch("Что делать при споре о вере?",expansion)?.scripture.map(e=>e.osis),expansion.references);
 assert.deepEqual(publicSearch("Притч. 3:7",expansion)?.scripture.map(e=>e.osis),["Prov.3.7"]);
});

test("Cloud.ru provider contract and separate public flag",async()=>{
 const env={SYMPHONY_AI_ENDPOINT:"https://foundation-models.api.cloud.ru/v1/chat/completions",SYMPHONY_AI_ALLOWED_ORIGIN:"https://foundation-models.api.cloud.ru",SYMPHONY_AI_MODEL:"GigaChat/GigaChat-4-708B-A41",SYMPHONY_AI_API_KEY:"test-only",SYMPHONY_AI_ENABLED:"true",SYMPHONY_PUBLIC_AI_ENABLED:"true"};
 const bodies:Record<string,unknown>[]=[];
 const fetcher:typeof fetch=async(url,init)=>{
  assert.equal(String(url),env.SYMPHONY_AI_ENDPOINT);
  bodies.push(JSON.parse(String(init?.body)));
  return Response.json({choices:[{finish_reason:"stop",message:{role:"assistant",content:JSON.stringify({queries:[],references:["Luke.10.16","2Tim.2.24"],themes:[]})}}]});
 };
 assert.equal(configuredPublicPlanner({...env,SYMPHONY_PUBLIC_AI_ENABLED:"false"},fetcher),null);
 assert.equal(configuredCompactModel({...env,SYMPHONY_AI_API_KEY:""},fetcher),null);
 await configuredPublicPlanner(env,fetcher)!({question:"Как вести себя в споре?",purpose:"practical",themes:[]});
 assert.equal(bodies[0].model,env.SYMPHONY_AI_MODEL);
 assert.equal(bodies[0].max_tokens,1800);assert.equal(bodies[0].stream,false);assert.equal(bodies[0].response_format,undefined);
});

test("GigaChat incomplete output is rejected without using its reasoning",async()=>{
 const env={SYMPHONY_AI_ENDPOINT:"https://foundation-models.api.cloud.ru/v1/chat/completions",SYMPHONY_AI_ALLOWED_ORIGIN:"https://foundation-models.api.cloud.ru",SYMPHONY_AI_MODEL:"GigaChat/GigaChat-4-708B-A41",SYMPHONY_AI_API_KEY:"mock-only",SYMPHONY_AI_ENABLED:"true",SYMPHONY_PUBLIC_AI_ENABLED:"true"};
 const f:typeof fetch=async()=>Response.json({choices:[{finish_reason:"length",message:{role:"assistant",content:'{"queries":[],"references":[],"themes":[]}'}}]});
 await assert.rejects(configuredPublicPlanner(env,f)!({question:"Тест",purpose:"auto",themes:[]}),/model_incomplete_output/);
});

test("related question is a candidate, not an automatic answer",()=>{
 const r=publicSearch("Как молиться за умерших родственников?")!;
 assert.equal(r.relatedQuestion?.id,"AP27");
 assert.equal(r.answer,null);
 assert.equal(r.retrievalStatus,"CANDIDATES");
 assert.ok(r.scripture.some(e=>e.osis==="Luke.20.38"));
 const selected=publicSearch(r.relatedQuestion!.question)!;
 assert.equal(selected.answer?.status,"EDITORIAL_DRAFT");
});
test("remembered wording inside question retrieves a real quotation",()=>{
 const r=publicSearch("Что означает соль земли?")!;
 assert.equal(r.retrievalStatus,"EXACT_QUOTE");
 assert.ok(r.scripture.some(e=>e.osis==="Matt.5.13"));
 assert.equal(r.answer,null);
 assert.equal(r.relatedQuestion,null);
 assert.equal(publicSearch("Притч. 3:7")?.retrievalStatus,"EXACT_REFERENCE");
 assert.equal(publicSearch("Как простить обидчика")?.retrievalStatus,"KNOWN_QUESTION");
});

test("model first search uses independent semantic plan and concise cited synthesis",async()=>{
 const q="Как относиться к людям которые не уважают Апостолов?";
 let called=0;
 const r=await modelFirstPublicSearch(q,async input=>{
  assert.equal(input.question,q);called++;
  return {queries:["с кротостью наставлять противников"],references:["Luke.10.16","2Tim.2.24-25","John.99.99"],themes:["авторитет посланников","кротость"]};
 },async input=>{
  called++;assert.equal(input.question,q);
  assert.ok(input.evidence.some(e=>e.locator==="2Tim.2.25"));
  assert.ok(!input.evidence.some(e=>e.locator==="2Tim.1.11"));
  const a=input.evidence.find(e=>e.locator==="Luke.10.16")!,b=input.evidence.find(e=>e.locator==="2Tim.2.24")!;
  return {statements:[{text:"Защищайте апостольское учение с кротостью, не вступая в ссоры.",citations:[{evidenceId:a.id,quote:a.text},{evidenceId:b.id,quote:b.text}]}]};
 });
 assert.equal(called,2);assert.equal(r?.aiStatus,"DRAFT_AI");assert.equal(r?.answer,null);
 assert.deepEqual(r?.scripture.map(e=>e.osis),["Luke.10.16","2Tim.2.24"]);
});
test("empty, malformed and failed plans do not fall back to random references",async()=>{
 const fail=async()=>{throw Error("unavailable")};
 for(const plan of [fail,async()=>({queries:[],references:["John.99.99"],themes:[]}),async()=>({wrong:true})]){
  const r=await modelFirstPublicSearch("Что делать при споре о вере?",plan,async()=>assert.fail("no synthesis"));
  assert.equal(r?.scripture.length,0);assert.equal(r?.answer,null);assert.equal(r?.aiAnswer,null);
 }
 assert.equal(readPublicModelPlan({queries:[],references:["2 Тим. 2:24-25"],themes:["кротость"]})?.references.length,2);
});
