import {readFileSync,statSync,mkdirSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {join} from "node:path";
import {rankKnownQuestionVectors,questionEncoder} from "../lib/known-question-index";
import {knownQuestionFormulations} from "../lib/known-answers";
import fixture from "../fixtures/evaluation/known-question-challenge-v2.json";
const sha=(b:Buffer)=>createHash("sha256").update(b).digest("hex");
function bytes(raw:unknown,n:number){
 if(typeof raw!=="string"||raw.length!==Math.ceil(n/3)*4)throw Error("bundle_size");
 const b=Buffer.from(raw,"base64");if(b.length!==n||b.toString("base64")!==raw)throw Error("bundle_encoding");
 return b;
}
export function validateQuestionBundle(raw:unknown){
 if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("bundle_object");
 const b=raw as Record<string,any>,dim=questionEncoder.dimensions;
 if(b.version!==1||!b.challenge||!Array.isArray(b.challenge.queries)||JSON.stringify(b.challenge.queries)!==JSON.stringify(fixture.cases.map(c=>c.query)))throw Error("bundle_challenge");
 const vectors=bytes(b.vectorsBase64,knownQuestionFormulations().length*dim*4);
 const queries=bytes(b.challenge.vectorsBase64,fixture.cases.length*dim*4);
 if(sha(queries)!==b.challenge.vectorsSha256)throw Error("bundle_query_checksum");
 const rows=fixture.cases.map((c,i)=>{
  const vector=Array.from({length:dim},(_,j)=>queries.readFloatLE((i*dim+j)*4));
  const result=rankKnownQuestionVectors(b.manifest,vectors,{...questionEncoder,vector});
  return {id:c.id,expected:c.expected,candidates:result.candidates.map(c=>c.id)};
 });
 const positive=rows.filter(r=>r.expected!==null);
 return {manifest:b.manifest,vectors,report:{mode:"CANDIDATES_ONLY",count:rows.length,positive:positive.length,hit1:positive.filter(r=>r.expected===r.candidates[0]).length,hit3:positive.filter(r=>r.candidates.includes(r.expected!)).length,rows}};
}
function main(){
 const [file,out]=process.argv.slice(2);
 if(!file||statSync(file).size>1500000)throw Error("bundle_size");
 const result=validateQuestionBundle(JSON.parse(readFileSync(file,"utf8")));
 if(out){
  mkdirSync(out,{recursive:false});
  writeFileSync(join(out,"vectors.f32"),result.vectors,{flag:"wx"});
  writeFileSync(join(out,"manifest.json"),JSON.stringify(result.manifest,null,2),{flag:"wx"});
 }
 console.log(JSON.stringify(result.report,null,2));
}
if(require.main===module)main();
