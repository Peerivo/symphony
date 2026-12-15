import test from "node:test";
import assert from "node:assert/strict";
import {expandedCoreCatalogueStats,expandedCoreCatalogueLinks} from "../lib/core-patristic-catalogue";
import {patristicCatalogueLinks} from "../lib/patristic-catalogue";
test("all 1500 sampled records retain validated direct links",()=>{
 const s=expandedCoreCatalogueStats();
 assert.equal(s.records,1500);assert.equal(s.links,2398);assert.equal(s.canonicalAddresses,2387);
 assert.deepEqual(s.authors.map(a=>[a.author,a.records,a.links]),[[76,500,679],[307,500,944],[133,500,775]]);
 assert.deepEqual(s.authors.flatMap(a=>a.missing),["Song.7:1a"]);
 assert.equal(s.authors.reduce((n,a)=>n+a.unsourced,0),15);
});
test("actual direct links combine authors, retain verse URL, never invent a text",()=>{
 const r=patristicCatalogueLinks(["Gen.1.4","Matt.1.1","Ps.1.1","Gal.1.1"]);
 for(const [author,ref] of [[76,"Gen.1.4"],[307,"Matt.1.1"],[133,"Ps.1.1"],[190,"Ps.1.1"],[190,"Gal.1.1"]] as const)
  assert.ok(r.some(x=>x.authorId===author&&x.reference===ref));
 assert.ok(r.every(x=>x.mode==="LINK_ONLY"&&x.verseUrl.includes(x.upstreamAddress)&&!Object.hasOwn(x,"text")));
 assert.equal(new Set(r.map(x=>x.recordId)).size,r.length);
 assert.deepEqual(expandedCoreCatalogueLinks(["Song.7.999"]),[]);
 assert.deepEqual(patristicCatalogueLinks(["Ps.1.1"],0),[]);
});
