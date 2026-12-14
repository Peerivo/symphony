import {discoverApologetics} from "../lib/apologetic-discovery";
import test from "node:test";
import assert from "node:assert/strict";
import corpus from "../fixtures/apologetics/disputed-passages-v1.json";
import {indexedVerse} from "../lib/scripture-index";
test("apologetic cards remain unapproved, separate from normative evidence",()=>{
 assert.equal(corpus.status,"DRAFT_REVIEW_REQUIRED");
 assert.equal(corpus.cases.length,28);
 assert.equal(new Set(corpus.cases.map(c=>c.id)).size,corpus.cases.length);
 for(const c of corpus.cases){
  assert.equal(c.reviewStatus,"DRAFT");
  assert.ok(["DOCUMENTED_POSITION","QUESTION_SOURCE","GENERAL_QUESTION"].includes(c.sourceRole));
  assert.equal(c.answerRole,"EDITORIAL_ORTHODOX_SUMMARY");
  assert.ok(c.question&&c.claim&&c.orthodoxResponse&&c.orthodoxLocator);
  assert.equal(new URL(c.claimSource).protocol,"https:");
  assert.equal(new URL(c.orthodoxSource).origin,"https://azbyka.ru");
  for(const r of [...c.disputedReferences,...c.contextReferences])assert.ok(indexedVerse(r),c.id+" "+r);
 }
});

test("draft discovery distinguishes exact references and natural questions; never exposes draft response as evidence",()=>{
 for(const [query,id] of [["Мф. 1:25","AP21"],["Мф. 23:9","AP23"],["Иак. 5:14","AP28"],["Зачем молиться за умерших?","AP27"],["Почему почитают мощи?","AP20"],["Что такое апостольское преемство?","AP25"]]){
  const rows=discoverApologetics(query);assert.ok(rows.some(x=>x.id===id),query);
  assert.ok(rows.every(x=>x.mode==="NAVIGATION_ONLY"&&x.reviewStatus==="DRAFT"&&!Object.hasOwn(x,"orthodoxResponse")&&!Object.hasOwn(x,"text")));
 }
 assert.deepEqual(discoverApologetics(""),[]);
 assert.deepEqual(discoverApologetics("абракадабра"),[]);
});
