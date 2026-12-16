import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {readEvaluationCases,evaluateModelCase,summarizeModelRows} from "../lib/model-search-evaluation";
import {compactPublicAnswer,publicSearch} from "../lib/public-search";
const fixture=readFileSync("fixtures/evaluation/public-search-100.tsv","utf8");
test("evaluation manifest contains 100 real corpus-valid authored cases",()=>{
 const cases=readEvaluationCases(fixture);
 assert.equal(cases.filter(c=>c.expected.length).length,90);
 assert.equal(cases.filter(c=>!c.expected.length).length,10);
 assert.throws(()=>readEvaluationCases(fixture.replace("John.9.3","John.99.99")));
});
test("mock instrumentation distinguishes planned evidence, final citations and transport failures",async()=>{
 const c={id:1,group:"conduct",query:"Как относиться к противникам веры?",expected:["2Tim.2.24"]};
 const r=await evaluateModelCase(c,async()=>({queries:[],references:["Luke.10.16","2Tim.2.24"],themes:[]}),async input=>{
  const e=input.evidence.find(e=>e.locator==="2Tim.2.24")!;
  return {statements:[{text:"Тестовый ответ.",citations:[{evidenceId:e.id,quote:e.text}]}]};
 });
 assert.equal(r.calls,2);assert.ok(r.planHit3&&r.evidenceHit&&r.finalHit3&&r.validAnswer);
 assert.equal(r.review,"PENDING");assert.deepEqual(r.refs,["2Tim.2.24"]);
 const n=await evaluateModelCase({id:2,group:"unrelated",query:"Как испечь пирог?",expected:[]},async()=>({queries:[],references:[],themes:[]}),async()=>assert.fail("no answer call"));
 assert.ok(n.abstained);assert.equal(n.calls,1);
 const failure=await evaluateModelCase(c,async()=>{throw Error("transport")},async()=>assert.fail("no answer call"));
 assert.equal(failure.status,"PLANNER_UNAVAILABLE");assert.equal(failure.abstained,false);
 const s=summarizeModelRows([r,n,failure]);
 assert.equal(s.attempted,3);assert.equal(s.calls,4);assert.equal(s.positive.validAnswers,1);assert.equal(s.errors,1);assert.equal(s.negative.abstained,1);assert.equal(s.humanReviewed,0);
});
test("model sees the exact relation of the historical source and may abstain",async()=>{
 const r=publicSearch("Притч. 3:7")!;
 const result=await compactPublicAnswer(r,async input=>{
  assert.ok(input.evidence.some(e=>e.sourceAuthority==="PATRISTIC"&&e.relation==="CITES"));
  return {statements:[]};
 });
 assert.equal(result?.status,"INSUFFICIENT_EVIDENCE");
 const reading=publicSearch("Кол. 2:8")!;
 assert.ok(reading.directFeofan.some(c=>c.relation==="READING_CONTEXT"));
 await compactPublicAnswer(reading,async input=>{
  assert.ok(input.evidence.some(e=>e.relation==="READING_CONTEXT"));
  return {statements:[]};
 });
});
