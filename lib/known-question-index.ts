import {readFileSync,statSync} from "node:fs";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {expandedKnownQuestionCatalog,knownQuestionFormulations,pendingQuestionFormulations} from "./known-answers";
export const questionEncoder={modelId:"intfloat/multilingual-e5-base",revision:"d128750597153bb5987e10b1c3493a34e5a4502a",dimensions:768,passagePrefix:"passage: ",queryPrefix:"query: ",maxSeqLength:512,normalization:"l2",dtype:"float32"} as const;
const sha=(v:string|Buffer)=>createHash("sha256").update(v).digest("hex");
export function questionCatalogHash(){return sha(JSON.stringify(knownQuestionFormulations()));}
export function pendingQuestionCatalogHash(){return sha(JSON.stringify(pendingQuestionFormulations()));}
function object(v:unknown){if(!v||typeof v!=="object"||Array.isArray(v))throw Error("question_vector_object");return v as Record<string,unknown>}
function checkEncoder(v:Record<string,unknown>){for(const [k,x] of Object.entries(questionEncoder))if(v[k]!==x)throw Error("question_encoder_mismatch");}
/** Candidate discovery only: no acceptance threshold, draft text or automatic answer. */
function rankSegment(manifest:unknown,bytes:Buffer,embedding:unknown,forms:readonly [string,string][]){
 const m=object(manifest),q=object(embedding);checkEncoder(m);checkEncoder(q);
 const dim=questionEncoder.dimensions;
 if(m.version!==1||m.catalogSha256!==sha(JSON.stringify(forms))||m.count!==forms.length||bytes.length!==forms.length*dim*4||m.vectorsSha256!==sha(bytes))throw Error("question_index_mismatch");
 const v=q.vector;
 if(!Array.isArray(v)||v.length!==dim||v.some(x=>typeof x!=="number"||!Number.isFinite(x)))throw Error("question_vector_invalid");
 const norm=Math.hypot(...v);if(Math.abs(norm-1)>.0001)throw Error("question_vector_norm");
 const best=new Map<string,number>();
 for(let i=0;i<forms.length;i++){
  let dot=0,squared=0;
  for(let k=0;k<dim;k++){
   const x=bytes.readFloatLE((i*dim+k)*4);
   if(!Number.isFinite(x))throw Error("question_vector_nonfinite");
   dot+=x*v[k];squared+=x*x;
  }
  if(Math.abs(squared-1)>.0001)throw Error("question_index_norm");
  const id=forms[i][0];best.set(id,Math.max(best.get(id)??-2,Math.max(-1,Math.min(1,dot/(norm*Math.sqrt(squared))))));
 }
 return best;
}
type Candidate={id:string;question:string;score:number};
function top(best:Map<string,number>,limit:number):Candidate[]{
 const names=new Map(expandedKnownQuestionCatalog().map(c=>[c.id,c.question]));
 return [...best].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,limit).map(([id,score])=>({id,question:names.get(id)!,score}));
}
export function rankKnownQuestionVectors(manifest:unknown,bytes:Buffer,embedding:unknown,limit=3,delta?:{manifest:unknown;bytes:Buffer}){
 const base=rankSegment(manifest,bytes,embedding,knownQuestionFormulations());
 const added=delta?rankSegment(delta.manifest,delta.bytes,embedding,pendingQuestionFormulations()):undefined;
 const best=new Map(base);
 if(added)for(const [id,score] of added)best.set(id,Math.max(best.get(id)??-2,score));
 const n=Math.min(5,Math.max(1,Math.floor(limit)||3));
 const candidates=top(best,n);
 // Preserve both segments' shortlist for verification; global top-N is still reported separately.
 const protectedCandidates=added?top(new Map([...top(base,n),...top(added,n)].map(c=>[c.id,c.score])),2*n):candidates;
 return {mode:"CANDIDATES_ONLY" as const,modelId:questionEncoder.modelId,catalogSha256:questionCatalogHash(),indexedFormulations:knownQuestionFormulations().length+(added?pendingQuestionFormulations().length:0),pendingFormulations:added?0:pendingQuestionFormulations().length,candidates,protectedCandidates};
}
function readSegment(dir:string,count:number){
 const manifest=join(dir,"manifest.json"),vectors=join(dir,"vectors.f32");
 if(statSync(manifest).size>16384||statSync(vectors).size!==count*questionEncoder.dimensions*4)throw Error("question_index_size");
 return {manifest:JSON.parse(readFileSync(manifest,"utf8")),bytes:readFileSync(vectors)};
}
export function searchKnownQuestionIndex(dir:string,embedding:unknown,deltaDir?:string){
 const base=readSegment(dir,knownQuestionFormulations().length);
 const delta=deltaDir?readSegment(deltaDir,pendingQuestionFormulations().length):undefined;
 return rankKnownQuestionVectors(base.manifest,base.bytes,embedding,3,delta);
}
