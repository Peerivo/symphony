import test from "node:test";
import assert from "node:assert/strict";
import {publicSearch} from "../lib/public-search";

test("v1 keeps local verse provenance and supplies a Russian Azbyka link",()=>{
 const r=publicSearch("Еф. 5:18")!;
 assert.equal(r.scripture[0].label,"Еф. 5:18");
 assert.equal(r.scripture[0].verseUrl,"https://azbyka.ru/biblia/in/?Eph.5:18=");
 assert.notEqual(r.scripture[0].verseUrl,r.scripture[0].url);
 assert.equal(r.summaryCandidates.length,0);
});
test("local thematic search returns original readings with separate draft summaries",()=>{
 const withoutVerse=publicSearch("Почему гордость препятствует искренней исповеди?")!;
 assert.equal(withoutVerse.scripture.length,0);
 assert.ok(withoutVerse.patristicTexts.length);
 assert.equal(withoutVerse.summaryCandidates.length,0);
 const r=publicSearch("Как понять слова о любви к ближнему?")!;
 assert.ok(r.scripture.length);
 assert.ok(r.summaryCandidates.length);
 assert.ok(r.summaryCandidates.every(c=>c.text && c.summary && c.relation==="SUMMARY_CANDIDATE" && !c.linkedLabels.length));
});
