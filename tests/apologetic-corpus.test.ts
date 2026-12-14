import test from "node:test";
import assert from "node:assert/strict";
import corpus from "../fixtures/apologetics/disputed-passages-v1.json";
import {indexedVerse} from "../lib/scripture-index";
test("apologetic cards remain unapproved, separate from normative evidence",()=>{
 assert.equal(corpus.status,"DRAFT_REVIEW_REQUIRED");
 assert.equal(corpus.cases.length,18);
 assert.equal(new Set(corpus.cases.map(c=>c.id)).size,corpus.cases.length);
 for(const c of corpus.cases){
  assert.equal(c.reviewStatus,"DRAFT");
  assert.equal(c.sourceRole,"DOCUMENTED_POSITION");
  assert.equal(c.answerRole,"EDITORIAL_ORTHODOX_SUMMARY");
  assert.ok(c.question&&c.claim&&c.orthodoxResponse&&c.orthodoxLocator);
  assert.equal(new URL(c.claimSource).protocol,"https:");
  assert.equal(new URL(c.orthodoxSource).origin,"https://azbyka.ru");
  for(const r of [...c.disputedReferences,...c.contextReferences])assert.ok(indexedVerse(r),c.id+" "+r);
 }
});
