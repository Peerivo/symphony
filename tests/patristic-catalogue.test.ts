import test from "node:test";
import assert from "node:assert/strict";
import {validatePatristicCatalogue,patristicCatalogueLinks} from "../lib/patristic-catalogue";
import {scriptureSkill} from "../lib/scripture-skill";
test("actual MCP snapshot resolves all 153 foreign keys and upstream verse addresses",()=>{
 const s=validatePatristicCatalogue();
 assert.equal(s.authorCount,3);assert.equal(s.sourceCount,551);assert.equal(s.sourceUrlCount,486);assert.equal(s.recordCount,90);assert.equal(s.linkCount,153);assert.equal(s.upstreamBooks,77);assert.equal(s.bodyCount,0);
 assert.equal(Object.values(s.upstreamRecordCounts).reduce((a,b)=>a+b,0),17629);
});
test("direct verse lookup returns real catalogue records, never text or publication approval",()=>{
 const links=patristicCatalogueLinks(["Gen.1.4","Matt.1.1","Isa.7.14","Isa.7.14"]);
 assert.ok(links.some(x=>x.recordId===71&&x.authorId===76));
 assert.ok(links.some(x=>x.recordId===29888&&x.authorId===307));
 assert.ok(links.every(x=>x.mode==="LINK_ONLY"&&x.alignment==="ADDRESS_ONLY"&&!Object.hasOwn(x,"text")));
 assert.equal(links.length,new Set(links.map(x=>x.recordId)).size);
 assert.deepEqual(patristicCatalogueLinks(["unknown","Gen.0.4"]),[]);
});
test("portable skill returns actual catalogue references separately from evidence",async()=>{
 const p=await scriptureSkill({query:"Быт. 1:4"});
 assert.ok(p.patristicCatalogue.some(x=>x.recordId===71));
 assert.ok(!p.evidence.some(x=>x.id==="71"));
});
