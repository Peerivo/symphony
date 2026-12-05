import {createHash} from "node:crypto";
import {readFileSync,statSync,writeFileSync,mkdirSync} from "node:fs";
import {join} from "node:path";
import {indexedAddresses,indexedVerse,synodalEdition} from "./scripture-index";
export type EmbeddingIdentity={modelId:string;revision:string;dimensions:number};
export type VectorManifest=EmbeddingIdentity&{version:1;sourceSha256:string;count:number;vectorsSha256:string};
const sha=(v:string|Buffer)=>createHash("sha256").update(v).digest("hex");
function record(x:unknown):Record<string,unknown>{
 if(!x||typeof x!=="object"||Array.isArray(x))throw Error("vector_object");
 return x as Record<string,unknown>;
}
function identity(raw:unknown):EmbeddingIdentity{
 const x=record(raw);
 if(typeof x.modelId!=="string"||!x.modelId.trim()||x.modelId.length>120||typeof x.revision!=="string"||!x.revision.trim()||x.revision.length>120||typeof x.dimensions!=="number"||!Number.isInteger(x.dimensions)||x.dimensions<2||x.dimensions>1024)throw Error("vector_identity");
 return {modelId:x.modelId,revision:x.revision,dimensions:x.dimensions};
}
function normalized(raw:unknown,dim:number):number[]{
 if(!Array.isArray(raw)||raw.length!==dim||raw.some(x=>typeof x!=="number"||!Number.isFinite(x)||Math.abs(x)>1e10))throw Error("vector_values");
 const norm=Math.hypot(...raw);
 if(!Number.isFinite(norm)||norm===0)throw Error("vector_zero");
 return raw.map(x=>x/norm);
}
/** The offline operator must calculate embeddings from the exact pinned verse text. */
export async function buildDenseIndex(rows:AsyncIterable<unknown>|Iterable<unknown>,config:EmbeddingIdentity,out:string){
 const id=identity(config),addresses=indexedAddresses(),indices=new Map(addresses.map((x,i)=>[x,i])),seen=new Set<string>();
 const bytes=Buffer.alloc(addresses.length*id.dimensions*4);
 for await(const raw of rows){
  const row=record(raw);
  if(Object.keys(row).sort().join(",")!=="osis,textSha256,vector"||typeof row.osis!=="string"||seen.has(row.osis)||!indices.has(row.osis))throw Error("vector_address");
  const verse=indexedVerse(row.osis)!;
  if(row.textSha256!==sha(verse.text))throw Error("vector_text_mismatch");
  const v=normalized(row.vector,id.dimensions),offset=indices.get(row.osis)!*id.dimensions*4;
  for(let i=0;i<v.length;i++)bytes.writeFloatLE(v[i],offset+i*4);
  seen.add(row.osis);
 }
 if(seen.size!==addresses.length)throw Error("vector_incomplete");
 const manifest:VectorManifest={version:1,...id,sourceSha256:synodalEdition.sha256,count:addresses.length,vectorsSha256:sha(bytes)};
 // Refuse to overwrite any existing index directory.
 mkdirSync(out,{recursive:false});
 writeFileSync(join(out,"vectors.f32"),bytes,{flag:"wx"});
 writeFileSync(join(out,"manifest.json"),JSON.stringify(manifest,null,2)+"\n",{flag:"wx"});
 return manifest;
}
export function searchDenseIndex(dir:string,query:unknown,limit=12){
 const manifestPath=join(dir,"manifest.json");
 if(statSync(manifestPath).size>16384)throw Error("vector_manifest_size");
 const m=record(JSON.parse(readFileSync(manifestPath,"utf8"))),id=identity(m);
 const addresses=indexedAddresses();
 if(m.version!==1||m.sourceSha256!==synodalEdition.sha256||m.count!==addresses.length||typeof m.vectorsSha256!=="string"||! /^[a-f0-9]{64}$/.test(m.vectorsSha256))throw Error("vector_manifest_mismatch");
 const q=record(query),qi=identity(q);
 if(qi.modelId!==id.modelId||qi.revision!==id.revision||qi.dimensions!==id.dimensions)throw Error("query_encoder_mismatch");
 const vec=normalized(q.vector,id.dimensions),file=join(dir,"vectors.f32");
 if(statSync(file).size!==addresses.length*id.dimensions*4)throw Error("vector_file_size");
 const bytes=readFileSync(file);
 if(sha(bytes)!==m.vectorsSha256)throw Error("vector_checksum");
 const scores:{osis:string;score:number}[]=[];
 for(let i=0;i<addresses.length;i++){
  let dot=0,norm=0;const offset=i*id.dimensions*4;
  for(let j=0;j<id.dimensions;j++){
   const value=bytes.readFloatLE(offset+j*4);
   if(!Number.isFinite(value))throw Error("vector_nonfinite");
   dot+=value*vec[j];norm+=value*value;
  }
  if(Math.abs(norm-1)>.0001)throw Error("vector_not_normalized");
  scores.push({osis:addresses[i],score:Math.max(-1,Math.min(1,dot/Math.sqrt(norm)))});
 }
 return {modelId:"dense:"+sha(JSON.stringify(id)).slice(0,32),sourceSha256:synodalEdition.sha256,candidates:scores.sort((a,b)=>b.score-a.score).slice(0,Math.min(12,Math.max(1,Math.floor(limit))))};
}
