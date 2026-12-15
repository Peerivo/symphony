import test from "node:test";
import assert from "node:assert/strict";
import {safeKnownAnswer,verifyKnownQuestion} from "../lib/known-question-verifier";
import {configuredQuestionVerifier} from "../lib/model-provider";
const context={purpose:"auto" as const,previousReferences:[]};
test("exact match needs no model; semantic rules give choices only",async()=>{
 const r=await verifyKnownQuestion("Как простить обидчика",context,async()=>{throw Error("unexpected model")});
 assert.equal(r.status,"EXACT");assert.equal(r.answer?.status,"KNOWN_EDITORIAL_DRAFT");
 const s=safeKnownAnswer("Как простить предателя?",context);
 assert.equal(s?.status,"AMBIGUOUS");assert.ok(!Object.hasOwn(s!,"response"));
});
test("verifier sees only bounded shortlist; proposes rather than answers",async()=>{
 const r=await verifyKnownQuestion("Была ли у орудия казни Спасителя перекладина?",context,async input=>{
  assert.deepEqual(input.candidates.map(c=>c.id),["AP10","AP14"]);
  assert.ok(input.candidates.every(c=>!Object.hasOwn(c,"response")));
  return {id:"AP10"};
 },["AP10","AP14"]);
 assert.equal(r.status,"PROPOSED");assert.equal(r.answer?.status,"AMBIGUOUS");
});
test("abstention, invalid outputs, conflicts and unavailable verifier",async()=>{
 const q="Была ли у орудия казни Спасителя перекладина?";
 for(const [raw,status] of [[{id:null},"ABSTAINED"],[{id:"AP20"},"INVALID"],[{id:"AP10",response:"fake"},"INVALID"]] as const){
  assert.equal((await verifyKnownQuestion(q,context,async()=>raw,["AP10"])).status,status);
 }
 assert.equal((await verifyKnownQuestion(q,context,async()=>{throw Error("offline")})).status,"UNAVAILABLE");
 assert.equal((await verifyKnownQuestion("Как простить предателя?",context,async()=>({id:"AP17"}))).status,"CONFLICT");
 for(const q of ["Мф. 1:25","Коран 4:171","Почему?","Как простить обидчика? Как молиться?"]){
  const c={...context,previousReferences:["John.3.16"]};
  assert.equal((await verifyKnownQuestion(q,c,async()=>{throw Error("must not invoke")})).status,"SKIPPED");
 }
 assert.equal(configuredQuestionVerifier({}),null);
});
