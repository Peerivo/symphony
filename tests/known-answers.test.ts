import test from "node:test";
import assert from "node:assert/strict";
import {knownAnswer,knownQuestionCatalog} from "../lib/known-answers";
import {indexedVerse} from "../lib/scripture-index";
import corpus from "../fixtures/apologetics/disputed-passages-v1.json";
import practical from "../fixtures/apologetics/practical-answers-v1.json";
import aliases from "../fixtures/apologetics/question-aliases-v1.json";
test("all stored questions and aliases resolve exactly to immutable draft with verified verse text",()=>{
 for(const c of [...corpus.cases.map(c=>({...c,aliases:aliases[c.id as keyof typeof aliases]})),...practical.cases]){
  for(const q of [c.question,...c.aliases]){
   const result=knownAnswer(q);
   assert.ok(result?.status==="KNOWN_EDITORIAL_DRAFT",q);
   assert.equal(result.id,c.id);assert.equal(result.match,"EXACT");
   assert.ok(result.evidence.every(e=>indexedVerse(e.osis!)?.text===e.text));
  }
 }
});
test("semantic rules require conjunctions and reject competing intentions",()=>{
 for(const [q,id] of [["Можно ли совершить крещение вместо покойного родственника?","AP17"],["Для чего в храме поминают усопших?","AP27"],["Не являются ли иконы кумирами?","AP09"],["Как простить предателя?","P02"],["Как сдержать раздражение в споре?","P08"]]){
  const r=knownAnswer(q);assert.ok(r?.status==="KNOWN_EDITORIAL_DRAFT",q);assert.equal(r.id,id);assert.equal(r.match,"SEMANTIC_RULE");
 }
 for(const q of ["Коран 4:171","Мф. 1:25","Как выучить Python?","Как простить обидчика? И зачем почитают мощи?","Что такое священство?","Как понимать Мф. 1:25 и почитание мощей?"]){
  assert.notEqual(knownAnswer(q)?.status,"KNOWN_EDITORIAL_DRAFT",q);
 }
 assert.equal(knownAnswer("Молитвы умершим и крещение за умерших — это одно и то же?")?.status,"AMBIGUOUS");
 assert.equal(knownAnswer("Почему?",{purpose:"auto",previousReferences:["John.3.16"]}),null);
 assert.equal(knownAnswer("Как простить обидчика",{purpose:"reference",previousReferences:[]}),null);
});

test("catalogue ID selection is constrained and explicitly a model hypothesis",()=>{
 const catalog=knownQuestionCatalog();
 assert.equal(catalog.length,38);
 assert.ok(catalog.every(c=>!Object.hasOwn(c,"response")));
 const r=knownAnswer("Бывает ли оправданное почитание вещественной святыни?",undefined,"AP20");
 assert.ok(r?.status==="KNOWN_EDITORIAL_DRAFT");
 assert.equal(r.match,"MODEL_HYPOTHESIS");
 assert.equal(knownAnswer("Почему иконы не являются идолами",undefined,"AP17"),null);
 assert.equal(knownAnswer("Коран 4:171",undefined,"AP20"),null);
 assert.equal(knownAnswer("Что делать?",undefined,"INVALID"),null);
});
