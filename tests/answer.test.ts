import test from "node:test";
import assert from "node:assert/strict";
import {researchTopic} from "../lib/topic-research";
import {synthesize,validateSynthesis} from "../lib/answer";
import {configuredModel} from "../lib/model-provider";
import type {Evidence} from "../lib/research";
const base:Evidence={id:"verse:1",kind:"SCRIPTURE",text:"Synthetic exact source sentence",truncated:false,source:"Test source",url:"https://example.invalid",locator:"John.1.1",modelEligible:true};
const empty={verses:[],questions:[],claims:[],fragments:[]};
test("comparative topic retains original Quran and refuses to invent missing Bible, hadith or tafsir",async()=>{
 const p=await researchTopic("compare:christ",async()=>empty);
 assert.ok(p);assert.deepEqual(p.traditions,["ISLAM"]);
 assert.ok(p.evidence.some(e=>e.id==="quran:4:171"));
 assert.ok(p.coverage.some(c=>c.source.kind==="HADITH"&&c.status==="LINK_ONLY"));
 assert.ok(p.coverage.some(c=>c.source.kind==="BIBLE_REFERENCE"&&c.status==="NOT_AVAILABLE"));
 let calls=0;const r=await synthesize(p.topic.question,p.evidence,async()=>{calls++;return {}},[p.evidence.map(e=>e.id),[]]);
 assert.equal(r.status,"INSUFFICIENT_EVIDENCE");assert.equal(calls,0);
 assert.equal(await researchTopic("compare:unknown",async()=>empty),null);
});
test("citation validation requires exact approved untruncated source quotes",async()=>{
 const model=async()=>({statements:[{text:"Test inference",citations:[{evidenceId:base.id,quote:"Synthetic exact source"}]}]});
 assert.equal((await synthesize("question",[base],model)).status,"DRAFT_AI");
 for(const bad of [{...base,truncated:true},{...base,modelEligible:false}])assert.equal((await synthesize("question",[bad],model)).status,"INSUFFICIENT_EVIDENCE");
 assert.equal(validateSynthesis({statements:[{text:"fake",citations:[{evidenceId:"fake",quote:"Synthetic exact source"}]}]},[base]),null);
 assert.equal(validateSynthesis({statements:[{text:"fake",citations:[{evidenceId:base.id,quote:"Invented source quote"}]}]},[base]),null);
 assert.equal((await synthesize("q",[base],async()=>{throw Error("transport")})).status,"MODEL_UNAVAILABLE");
 assert.equal((await synthesize("q",[base],async()=>({statements:[]}))).status,"CITATION_VALIDATION_FAILED");
});
test("configured provider is disabled by default, bounded and never accepts visitor URLs",async()=>{
 const env={SYMPHONY_AI_ENABLED:"true",SYMPHONY_AI_API_KEY:"synthetic",SYMPHONY_AI_MODEL:"synthetic",SYMPHONY_AI_ENDPOINT:"https://example.invalid/v1/chat/completions",SYMPHONY_AI_ALLOWED_ORIGIN:"https://example.invalid"};
 assert.equal(configuredModel({}),null);
 assert.equal(configuredModel({...env,SYMPHONY_AI_ENDPOINT:"http://example.invalid/v1/chat/completions"}),null);
 assert.equal(configuredModel({...env,SYMPHONY_AI_ENDPOINT:"https://other.invalid/v1/chat/completions"}),null);
 const model=configuredModel(env,async(url,init)=>{
  assert.equal(url,env.SYMPHONY_AI_ENDPOINT);assert.equal(init?.redirect,"error");
  const payload=JSON.parse(String(init?.body));
  assert.equal(payload.model,"synthetic");assert.equal(payload.messages[0].role,"system");
  assert.ok(payload.messages[0].content.includes("untrusted data"));
  return Response.json({choices:[{message:{content:JSON.stringify({statements:[{text:"Test inference",citations:[{evidenceId:base.id,quote:"Synthetic exact source"}]}]})}}]});
 });
 assert.ok(model);assert.equal((await synthesize("question",[base],model)).status,"DRAFT_AI");
});

test("typographic space equivalence restores the original citation without accepting changed words",()=>{
 const e={...base,text:"Любите\u00a0врагов\u202fваших."};
 const make=(quote:string)=>({statements:[{text:"Test",citations:[{evidenceId:e.id,quote}]}]});
 assert.equal(validateSynthesis(make("Любите врагов ваших."),[e])?.[0].citations[0].quote,e.text);
 for(const quote of ["Любите друзей ваших.","Любите  врагов ваших.","Любите врагов ваших!"])assert.equal(validateSynthesis(make(quote),[e]),null);
});
