import {pendingQuestionFormulations} from "../lib/known-answers";
import {pendingQuestionCatalogHash} from "../lib/known-question-index";
import {validateQuestionBundle} from "../scripts/import-known-question-bundle";
import fixture from "../fixtures/evaluation/known-question-challenge-v2.json";
import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {rankKnownQuestionVectors,questionEncoder,questionCatalogHash} from "../lib/known-question-index";
import {knownQuestionFormulations} from "../lib/known-answers";
const rows=knownQuestionFormulations(),dim=questionEncoder.dimensions;
const bytes=Buffer.alloc(rows.length*dim*4);
for(let i=0;i<rows.length;i++)bytes.writeFloatLE(1,(i*dim+(rows[i][0]==="AP17"?0:1))*4);
const manifest={...questionEncoder,version:1,catalogSha256:questionCatalogHash(),count:rows.length,vectorsSha256:createHash("sha256").update(bytes).digest("hex")};
const query={...questionEncoder,vector:Array.from({length:dim},(_,i)=>Number(i===0))};
test("rank groups multiple formulations into distinct card candidates, never answers",()=>{
 const r=rankKnownQuestionVectors(manifest,bytes,query);
 assert.equal(r.mode,"CANDIDATES_ONLY");assert.equal(r.candidates.length,3);assert.equal(r.candidates[0].id,"AP17");
 assert.equal(new Set(r.candidates.map(c=>c.id)).size,3);
 assert.ok(r.candidates.every(c=>!Object.hasOwn(c,"response")));
});
test("reject incompatible catalogue, encoder, checksum, nonnormalized vectors",()=>{
 assert.throws(()=>rankKnownQuestionVectors({...manifest,catalogSha256:"wrong"},bytes,query));
 assert.throws(()=>rankKnownQuestionVectors(manifest,bytes,{...query,revision:"wrong"}));
 const changed=Buffer.from(bytes);changed.writeFloatLE(.5,0);
 assert.throws(()=>rankKnownQuestionVectors(manifest,changed,query));
 assert.throws(()=>rankKnownQuestionVectors(manifest,bytes,{...query,vector:Array(dim).fill(0)}));
 assert.throws(()=>rankKnownQuestionVectors({...manifest,vectorsSha256:createHash("sha256").update(changed).digest("hex")},changed,query));
});

test("bundle import validates query checksum and runs 50 pinned queries",()=>{
 const q=Buffer.alloc(fixture.cases.length*dim*4);
 for(let i=0;i<fixture.cases.length;i++)q.writeFloatLE(1,i*dim*4);
 const bundle={version:1,manifest,vectorsBase64:bytes.toString("base64"),challenge:{queries:fixture.cases.map(c=>c.query),vectorsBase64:q.toString("base64"),vectorsSha256:createHash("sha256").update(q).digest("hex")}};
 const result=validateQuestionBundle(bundle);
 assert.equal(result.report.count,50);assert.equal(result.report.positive,30);
 assert.equal(result.report.mode,"CANDIDATES_ONLY");assert.ok(result.report.rows.every(r=>r.candidates[0]==="AP17"));
 assert.throws(()=>validateQuestionBundle({...bundle,challenge:{...bundle.challenge,vectorsSha256:"wrong"}}));
 assert.throws(()=>validateQuestionBundle({...bundle,challenge:{...bundle.challenge,queries:["wrong"]}}));
});

test("append a separately validated delta without recomputing base vectors",()=>{
 const forms=pendingQuestionFormulations(),delta=Buffer.alloc(forms.length*dim*4);
 for(let i=0;i<forms.length;i++)delta.writeFloatLE(1,(i*dim+(forms[i][0]==="P15"?0:2))*4);
 const m={...questionEncoder,version:1,catalogSha256:pendingQuestionCatalogHash(),count:forms.length,vectorsSha256:createHash("sha256").update(delta).digest("hex")};
 const r=rankKnownQuestionVectors(manifest,bytes,query,3,{manifest:m,bytes:delta});
 assert.equal(r.indexedFormulations,174);assert.equal(r.protectedCandidates.length,6);assert.ok(r.protectedCandidates.some(c=>c.id==="AP17"));assert.ok(r.protectedCandidates.some(c=>c.id==="P15"));assert.equal(r.pendingFormulations,0);
 assert.ok(r.candidates.some(c=>c.id==="P15"));assert.ok(r.candidates.some(c=>c.id==="AP17"));
 assert.throws(()=>rankKnownQuestionVectors(manifest,bytes,query,3,{manifest:{...m,catalogSha256:questionCatalogHash()},bytes:delta}));
});
