import test from "node:test";
import assert from "node:assert/strict";
import {patristicTextStats,patristicReadingRegistry,searchPatristicTexts,patristicSection} from "../lib/patristic-texts";
test("daily readings corpus and original sermons are preserved independently",()=>{
 assert.equal(patristicTextStats().sections,385);
 assert.equal(patristicTextStats().paragraphs,881);
 assert.equal(patristicTextStats("feofan1881-").characters,397115);
 const readings=patristicReadingRegistry();
 assert.equal(readings.length,318);
 assert.equal(readings.reduce((n,r)=>n+r.references.length,0),6177);
 assert.equal(readings.filter(r=>r.unresolved.length).length,14);
 const p=searchPatristicTexts("Притч. 3:7").find(p=>p.parent.startsWith("feofan1881-"));
 assert.ok(p);assert.equal(p.relation,"CITES");
 assert.equal(patristicSection(p.parent)?.text.slice(p.start,p.end),p.text);
});
test("reading links do not claim a direct quotation",()=>{
 const r=patristicReadingRegistry().find(x=>x.references.length>2)!;
 const hits=searchPatristicTexts(r.references[0],[],6);
 assert.ok(hits.length);
 for(const p of hits)if(p.relation==="READING_CONTEXT"){
  assert.equal(p.matchedReferences.length,0);assert.ok(p.matchedReadings.length);
 }
});
