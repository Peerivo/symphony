import test from "node:test";
import assert from "node:assert/strict";
import {directFeofanReadings,lookupFeofanForQuery,directFeofanEvidence,patristicResearch,patristicSection} from "../lib/patristic-texts";
import {scriptureSkill} from "../lib/scripture-skill";
test("Proverbs 3:7 retrieves the entire daily reflection by address, including explanation after citation",()=>{
 const r=directFeofanReadings(["Prov.3.7"]);
 assert.equal(r.mode,"DIRECT_ADDRESS");assert.deepEqual(r.covered,["Prov.3.7"]);
 const p=r.sections.find(s=>s.id==="feofan1881-083")!;
 assert.ok(p);assert.equal(p.text,patristicSection(p.id)?.text);
 assert.ok(p.text.replace(/\s+/gu," ").includes("Положи в этом предел"));
 assert.equal(p.relation,"CITES");assert.deepEqual(p.citationParagraphs,[1]);
 const evidence=directFeofanEvidence([p]);assert.equal(evidence[0].text,p.text);
 assert.deepEqual(directFeofanEvidence([{...p,text:"fake"}]),[]);
});
test("lectionary context is distinct from explicit quotation; deduplicate sections, protect exact addresses",()=>{
 const r=directFeofanReadings(["Col.2.8","Col.2.9","Col.2.8"]);
 assert.equal(r.requested.length,2);
 const p=r.sections.find(s=>s.id==="feofan1881-006")!;
 assert.ok(p);assert.equal(p.relation,"READING_CONTEXT");assert.equal(p.citationParagraphs.length,0);
 assert.deepEqual(p.matchedReadings,["Col.2.8","Col.2.9"]);
 const exact=lookupFeofanForQuery("Притч. 3:7",["Col.2.8"]);
 assert.deepEqual(exact.requested,["Prov.3.7"]);assert.ok(!exact.sections.some(s=>s.id==="feofan1881-006"));
 assert.deepEqual(directFeofanReadings(["Gen.999.999"]).sections,[]);
 const pack=patristicResearch("Притч. 3:7",["Prov.3.7"]);
 assert.ok(pack.directFeofan.sections.length);assert.ok(pack.patristicTexts.every(s=>!pack.directFeofan.sections.some(x=>x.id===s.parent)));
});
test("skill returns direct complete reflection separately from ranked text",async()=>{
 const p=await scriptureSkill({query:"Притч. 3:7"});
 assert.ok(p.directFeofan?.sections.some(s=>s.id==="feofan1881-083"));
 assert.ok(p.references.includes("Prov.3.7"));
});
