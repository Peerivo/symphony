import test from "node:test";
import assert from "node:assert/strict";
import fixture from "../fixtures/apologetics/reviewed-question-drafts-v1.json";
import {knownAnswer,knownQuestionFormulations,pendingQuestionFormulations,expandedKnownQuestionCatalog} from "../lib/known-answers";
import {fastPublicSearch} from "../lib/fast-retrieval";
import {indexedVerse} from "../lib/scripture-index";
test("reviewed drafts resolve locally without changing frozen embedding catalogues",async()=>{
 assert.equal(knownQuestionFormulations().length,114);
 assert.equal(pendingQuestionFormulations().length,60);
 assert.equal(expandedKnownQuestionCatalog().length,58);
 const ids=new Set<string>();
 for(const c of fixture.cases){
  assert.ok(!ids.has(c.id));ids.add(c.id);
  assert.equal(c.reviewStatus,"DRAFT");
  assert.ok(c.references.length&&c.references.every(r=>indexedVerse(r)));
  const match=knownAnswer(c.question);
  assert.equal(match?.status,"KNOWN_EDITORIAL_DRAFT",c.question);
  if(match?.status==="KNOWN_EDITORIAL_DRAFT"){assert.equal(match.id,c.id);assert.equal(match.match,"EXACT");assert.equal(match.source,undefined)}
  let calls=0;
  const r=await fastPublicSearch(c.question,async()=>{calls++;return {}});
  assert.equal(calls,0,c.question);
  assert.equal(r?.aiStatus,"EDITORIAL_READY");
  assert.equal(r?.answer?.text,c.response);
 }
 assert.equal(knownAnswer("How does this work?",undefined,fixture.cases[0].id),null);
});
