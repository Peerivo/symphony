import test from "node:test";
import assert from "node:assert/strict";
import {publicSearch} from "../lib/public-search";
import {patristicSection} from "../lib/patristic-texts";
test("public search returns exact verse and whole direct reflection",()=>{
 const r=publicSearch("Притч. 3:7")!;
 assert.equal(r.mode,"REFERENCE");assert.equal(r.scripture[0].label,"Притч. 3:7");assert.deepEqual(r.scripture.map(e=>e.osis),["Prov.3.7"]);
 assert.equal(r.directFeofan.find(x=>x.id==="feofan1881-083")?.text,patristicSection("feofan1881-083")?.text);
});
test("public search includes both actual direct authors and does not invent full texts",()=>{
 const r=publicSearch("Пс. 1:1")!;
 assert.ok(r.catalogue.some(c=>c.authorId===133));assert.ok(r.catalogue.some(c=>c.authorId===190));
 assert.ok(r.catalogue.every(c=>c.mode==="LINK_ONLY"&&!Object.hasOwn(c,"text")));
});
test("known questions marked editorial draft and unrelated questions abstain",()=>{
 assert.equal(publicSearch("Как простить обидчика")?.answer?.status,"EDITORIAL_DRAFT");
 assert.equal(publicSearch("Как приготовить пиццу?")?.status,"NO_MATCH");
 assert.equal(publicSearch(" "),null);assert.equal(publicSearch("x".repeat(301)),null);
});
