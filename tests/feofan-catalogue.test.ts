import test from "node:test";
import assert from "node:assert/strict";
import {feofanCatalogueLinks,feofanCatalogueStats} from "../lib/feofan-catalogue";
import {patristicCatalogueLinks} from "../lib/patristic-catalogue";
import {directFeofanReadings} from "../lib/patristic-texts";
test("all upstream Feofan commentary records and verse links are validated",()=>{
 const s=feofanCatalogueStats();
 assert.equal(s.records,2155);assert.equal(s.sourceCount,44);assert.equal(s.links,2387);
 assert.equal(s.distinctUpstreamVerses,2373);assert.equal(s.canonicalAddresses,2368);
 assert.equal(s.outsideCanon,3);assert.equal(s.missingLocalAddress,2);assert.equal(s.unsourcedRecords,95);
});
test("lookup returns actual per-verse metadata, never unlicensed bodies",()=>{
 const r=feofanCatalogueLinks(["Gal.1.1","Rom.8.28","Ps.118.1","Gal.1.1"]);
 assert.ok(r.some(x=>x.recordId===95936&&x.reference==="Gal.1.1"));
 assert.equal(r.length,new Set(r.map(x=>x.recordId)).size);
 assert.ok(r.every(x=>x.mode==="LINK_ONLY"&&x.verseUrl.includes(x.upstreamAddress)&&!Object.hasOwn(x,"text")));
 assert.deepEqual(feofanCatalogueLinks(["Sir.1.1","Prov.999.999"]),[]);
 assert.ok(patristicCatalogueLinks(["Gal.1.1"]).some(x=>x.recordId===95936));
 assert.ok(directFeofanReadings(["Prov.3.7"]).sections.some(x=>x.id==="feofan1881-083"));
});
