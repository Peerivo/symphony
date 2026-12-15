import test from "node:test";
import assert from "node:assert/strict";
import extension from "../fixtures/apologetics/practical-answers-extension-v1.json";
import {knownAnswer,knownQuestionFormulations,pendingQuestionFormulations,expandedKnownQuestionCatalog} from "../lib/known-answers";
import {indexedVerse} from "../lib/scripture-index";
import {questionCatalogHash} from "../lib/known-question-index";
import {contrastQuestions} from "../lib/question-contrast";
test("new draft cards and aliases resolve without invalidating frozen vector snapshot",()=>{
 assert.equal(expandedKnownQuestionCatalog().length,58);
 assert.equal(knownQuestionFormulations().length,114);
 assert.equal(pendingQuestionFormulations().length,60);
 assert.equal(questionCatalogHash(),"d3a0e6c7cf8898e5dee3b2c471d42e21a1c53e7a133b38126bff0183d036c63f");
 for(const c of extension.cases){
  assert.equal(c.reviewStatus,"DRAFT");
  assert.ok(c.references.every(r=>indexedVerse(r)),c.id);
  for(const q of [c.question,...c.aliases]){
   const r=knownAnswer(q);
   assert.ok(r?.status==="KNOWN_EDITORIAL_DRAFT",q);assert.equal(r.id,c.id);assert.equal(r.match,"EXACT");
  }
 }
});
test("contrast layer distinguishes object and action and never inserts unseen candidate",()=>{
 const cs=["AP17","AP27","AP15"].map((id,i)=>({id,question:id,score:.9-i*.01}));
 assert.equal(contrastQuestions("Зачем поминать усопших?",cs).candidates[0].id,"AP27");
 assert.equal(contrastQuestions("Крещение умерших и молитвы за умерших",cs).mode,"UNCHANGED");
 assert.equal(contrastQuestions("Что такое апостольское преемство",cs).mode,"UNCHANGED");
});
