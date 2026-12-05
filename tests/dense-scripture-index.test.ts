import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdtempSync,rmSync,readFileSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {indexedAddresses,indexedVerse} from "../lib/scripture-index";
import {buildDenseIndex,searchDenseIndex} from "../lib/dense-scripture-index";
const model={modelId:"synthetic",revision:"test-v1",dimensions:2};
const hash=(text:string)=>createHash("sha256").update(text).digest("hex");
function* rows(){for(const osis of indexedAddresses())yield {osis,textSha256:hash(indexedVerse(osis)!.text),vector:osis==="John.5.4"?[1,0]:[0,1]}}
test("offline import verifies all 31169 verse hashes and queries exact encoder",async()=>{
 const root=mkdtempSync(join(tmpdir(),"symphony-vector-")),dir=join(root,"index");
 try{
  const manifest=await buildDenseIndex(rows(),model,dir);
  assert.equal(manifest.count,31169);
  const query={...model,vector:[1,0]};
  assert.equal(searchDenseIndex(dir,query).candidates[0].osis,"John.5.4");
  assert.throws(()=>searchDenseIndex(dir,{...query,revision:"wrong"}),/query_encoder_mismatch/);
  assert.throws(()=>searchDenseIndex(dir,{...query,vector:[0,0]}),/vector_zero/);
  assert.throws(()=>searchDenseIndex(dir,{...query,vector:[NaN,1]}),/vector_values/);
  const bytes=readFileSync(join(dir,"vectors.f32"));bytes[0]^=1;writeFileSync(join(dir,"vectors.f32"),bytes);
  assert.throws(()=>searchDenseIndex(dir,query),/vector_checksum/);
  await assert.rejects(buildDenseIndex(rows(),model,dir),/EEXIST/);
 }finally{rmSync(root,{recursive:true,force:true})}
});
test("reject incomplete, duplicate, wrong text and invalid vector",async()=>{
 const root=mkdtempSync(join(tmpdir(),"symphony-bad-vector-"));
 try{
  const row=rows().next().value!;
  for(const [data,pattern] of [[[],/vector_incomplete/],[[row,row],/vector_address/],[[{...row,textSha256:"wrong"}],/vector_text_mismatch/],[[{...row,vector:[Infinity,1]}],/vector_values/]] as const)await assert.rejects(buildDenseIndex(data,model,join(root,"bad")),pattern);
 }finally{rmSync(root,{recursive:true,force:true})}
});
