import {readFileSync,statSync} from "node:fs";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {questionEncoder} from "./known-question-index";
import {patristicSection} from "./patristic-texts";
import receipt from "../experiments/results/patristic-e5-verified-summary-20261215.json";
const sha=(b:string|Buffer)=>createHash("sha256").update(b).digest("hex");
type Row={id:string;parent:string;text:string;start:number;end:number;sha256:string;parentSha256:string;tokens:number;references:string[];reviewStatus:string;displayAllowed:boolean;modelAllowed:boolean};
function object(v:unknown){if(!v||typeof v!=="object"||Array.isArray(v))throw Error("patristic_index_object");return v as Record<string,unknown>}
function bounded(dir:string,file:string,max:number){
 const p=join(dir,file);if(statSync(p).size>max)throw Error("patristic_index_size");return readFileSync(p);
}
/** Only the replay-verified corpus snapshot is accepted. New snapshots need a separate receipt. */
export function rankPatristicDense(manifest:unknown,raw:Buffer,bytes:Buffer,embedding:unknown,excluded:readonly string[]=[],limit=5){
 const m=object(manifest),q=object(embedding);
 for(const [k,v] of Object.entries(questionEncoder))if(q[k]!==v)throw Error("patristic_encoder_mismatch");
 if(m.version!==1||m.modelId!==receipt.modelId||m.revision!==receipt.revision||m.dimensions!==768||m.count!==receipt.fragments||m.sections!==receipt.sections||m.prefix!=="passage: "||m.maxTokens!==384||m.overlapTokens!==32||m.dtype!=="float32-le"||m.reviewStatus!=="DRAFT"||m.rowsSha256!==receipt.rowsSha256||m.parentsSha256!==receipt.parentsSha256||m.vectorsSha256!==receipt.vectorsSha256||sha(raw)!==receipt.rowsSha256||sha(bytes)!==receipt.vectorsSha256||bytes.length!==receipt.fragments*768*4)throw Error("patristic_index_mismatch");
 const v=q.vector;
 if(!Array.isArray(v)||v.length!==768||v.some(x=>typeof x!=="number"||!Number.isFinite(x))||Math.abs(Math.hypot(...v)-1)>.0001)throw Error("patristic_query_vector");
 const rows=JSON.parse(raw.toString("utf8")) as Row[];
 if(rows.length!==receipt.fragments)throw Error("patristic_row_count");
 const best=new Map<string,{row:Row;score:number}>();
 const skip=new Set(excluded);
 for(let i=0;i<rows.length;i++){
  const row=rows[i];let dot=0,norm=0;
  for(let k=0;k<768;k++){const x=bytes.readFloatLE((i*768+k)*4);dot+=x*v[k];norm+=x*x}
  if(!Number.isFinite(dot)||Math.abs(norm-1)>.0002)throw Error("patristic_vector_norm");
  if(skip.has(row.parent))continue;
  const prev=best.get(row.parent);
  if(!prev||dot>prev.score||dot===prev.score&&row.id<prev.row.id)best.set(row.parent,{row,score:dot});
 }
 const candidates=[...best.values()].sort((a,b)=>b.score-a.score||(a.row.id<b.row.id?-1:a.row.id>b.row.id?1:0)).slice(0,Math.min(10,Math.max(1,Math.floor(limit)||5))).map(({row,score})=>{
  const s=patristicSection(row.parent);
  if(!s||s.sha256!==row.parentSha256||Array.from(s.text).slice(row.start,row.end).join("")!==row.text||sha(row.text)!==row.sha256||row.reviewStatus!=="DRAFT"||!row.displayAllowed)throw Error("patristic_fragment_source");
  return {id:row.id,parent:row.parent,author:s.author,work:s.work,edition:s.edition,url:s.url,locator:s.locator,fragmentText:row.text,references:row.references,score,relation:"THEMATIC_CANDIDATE" as const,reviewStatus:"DRAFT" as const};
 });
 return {mode:"CANDIDATES_ONLY" as const,modelId:receipt.modelId,indexedFragments:rows.length,candidates};
}
export function searchPatristicDenseIndex(dir:string,embedding:unknown,excluded:readonly string[]=[]){
 return rankPatristicDense(JSON.parse(bounded(dir,"manifest.json",16384).toString("utf8")),bounded(dir,"fragments.json",5000000),bounded(dir,"vectors.f32",5000000),embedding,excluded);
}
