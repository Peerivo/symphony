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
