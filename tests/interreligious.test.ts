import test from "node:test";
import assert from "node:assert/strict";
import { comparativeContext, comparativeTopics, comparativeSources, parseComparativeReference } from "../lib/interreligious";
import { research } from "../lib/research";
import { parseReference } from "../lib/search-query";

test("comparative catalog has distinct namespaces, bounded verified link set and two perspectives in each theme", () => {
  assert.equal(comparativeTopics.length, 6);
  assert.equal(new Set(comparativeSources.map(s=>s.id)).size, comparativeSources.length);
  for (const topic of comparativeTopics) {
    assert.ok(topic.sources.some(s=>s.tradition==="ISLAM"));
    assert.ok(topic.sources.some(s=>s.tradition==="ORTHODOX_CHRISTIANITY"));
  }
  for(const s of comparativeSources) {
    if(s.mode==="LINK_ONLY") assert.ok(["quran.com","sunnah.com","www.oca.org"].includes(new URL(s.url).hostname));
    else assert.ok(parseReference(s.label));
  }
  assert.ok(comparativeSources.some(s=>s.kind==="TAFSIR"));
});
test("Quran, hadith and tafsir references never collide with scripture", () => {
  assert.equal(parseComparativeReference("Коран 3:45")?.source?.kind, "QURAN");
  assert.equal(parseComparativeReference("аль-Бухари 3443")?.source?.kind, "HADITH");
  assert.equal(parseComparativeReference("Тафсир Ибн Касир 4:171")?.source?.kind, "TAFSIR");
  assert.equal(parseComparativeReference("Ин 3:45"), null);
  assert.equal(parseComparativeReference("3:45"), null);
  assert.equal(parseComparativeReference("Коран 3:45?evil=1"), null);
  assert.equal(comparativeContext("Коран 999:999")?.status,"NOT_INDEXED");
  assert.equal(comparativeContext("Коран 999:999")?.source,null);
});
test("explicit Islamic references do not query Bible search; links alone are not evidence", async () => {
  let calls = 0;
  const local = async () => { calls++; throw Error("not called"); };
  for (const q of ["Бухари 1","Тафсир Ибн Касир 112:1","Коран 999:999"]) {
    const pack = await research(q,local);
    assert.equal(pack?.localStatus,"NOT_APPLICABLE");
    assert.equal(pack?.evidenceStatus,"INSUFFICIENT_EVIDENCE");
    assert.equal(pack?.answerStatus,"NOT_GENERATED");
    assert.deepEqual(pack?.evidence,[]);
    assert.deepEqual(pack?.externalLinks,[]);
    assert.ok(pack?.comparative);
  }
  assert.equal(calls,0);
});

test("licensed Arabic original is evidence, not a translation or Bible verse", async()=>{
 const pack=await research("Коран 4:171",async()=>{throw Error("must not query Bible")});
 assert.equal(pack?.comparative?.status,"ORIGINAL_AVAILABLE");
 assert.equal(pack?.evidenceStatus,"EVIDENCE_FOUND");
 assert.equal(pack?.evidence[0]?.kind,"QURAN_TEXT");
 assert.equal(pack?.evidence[0]?.id,"quran:4:171");
 assert.equal(pack?.evidence[0]?.language,"ar");
 assert.equal(pack?.evidence[0]?.text,pack?.comparative?.original?.text);
 assert.equal(pack?.answerStatus,"NOT_GENERATED");
 assert.ok(comparativeContext("Коран 114:6")?.original);
 assert.equal(comparativeContext("Коран 114:7")?.original,null);
});
