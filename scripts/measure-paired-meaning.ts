import { readFileSync, writeFileSync, renameSync, closeSync, openSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { createHash } from "node:crypto";
import { configuredMeaningOnly, readMeaningOnly, configuredPublicPlanner } from "../lib/model-provider";
import { readPublicModelPlan } from "../lib/public-search";
import { readEvaluationCases } from "../lib/model-search-evaluation";
import { searchIndex, searchSparseVectors, indexedVerse } from "../lib/scripture-index";
import { fuseReferences } from "../lib/research-context";
import { parseReference } from "../lib/search-query";
const ids=[1,12,18,22,31,41,51,61,71,80];
const source=readFileSync("fixtures/evaluation/public-search-100.tsv","utf8");
const cases=readEvaluationCases(source).filter(c=>ids.includes(c.id));
const sha=(s:string)=>createHash("sha256").update(s).digest("hex");
const out=process.argv[2];
if(!out||!/^\/var\/tmp\/symphony-paired-[a-zA-Z0-9-]+\.json$/.test(out))throw Error("new report path required");
const fetcher:typeof fetch=(url,init)=>fetch(url,{...init,signal:AbortSignal.timeout(45000)});
const meaning=configuredMeaningOnly(process.env,fetcher),combined=configuredPublicPlanner(process.env,fetcher);
if(!meaning||!combined)throw Error("provider not configured");
const local=(queries:string[])=>fuseReferences(queries.flatMap(q=>[searchIndex(q,10).map(v=>v.osis),searchSparseVectors(q,10).map(v=>v.osis)]),12);
const addresses=(raw:unknown)=>{const a=(raw as {references?:unknown}).references;if(!Array.isArray(a))return [];return [...new Set(a.flatMap(x=>{if(typeof x!=="string")return [];const r=parseReference(x);return r?Array.from({length:Math.min(16,r.endVerse-r.verse+1)},(_,i)=>r.book+"."+r.chapter+"."+(r.verse+i)):[]}))].filter(r=>!!indexedVerse(r)).slice(0,12)};
const metrics=(refs:string[],expected:string[])=>({hit3:refs.slice(0,3).some(r=>expected.includes(r)),hit5:refs.slice(0,5).some(r=>expected.includes(r)),hit10:refs.slice(0,10).some(r=>expected.includes(r)),recall5:refs.slice(0,5).filter(r=>expected.includes(r)).length/expected.length,recall10:refs.slice(0,10).filter(r=>expected.includes(r)).length/expected.length});
type Row={id:number,mode:string,status:string,providerMs:number,localMs:number|null,localRefs:string[],modelRefs:string[],localMetrics:ReturnType<typeof metrics>|null,modelMetrics:ReturnType<typeof metrics>|null,queries:string[]};
const rows:Row[]=[];
closeSync(openSync(out,"wx",0o600));
const save=(stop:string)=>{const temp=out+".next";writeFileSync(temp,JSON.stringify({mode:"PAIRED_LIVE",fixtureSha256:sha(source),ids,stop,rows},null,2)+"\n",{flag:"wx",mode:0o600});renameSync(temp,out)};
async function main(){
 // Warm both indexes, not the provider. Alternating call order to reduce drift.
 local(["любовь к ближнему"]);
 let consecutive=0;save("STARTED");
 for(let i=0;i<cases.length;i++){
  const c=cases[i],start=performance.now();
  for(const mode of i%2===0?["meaning","combined"]:["combined","meaning"]){
   const t=performance.now();
   const row:Row={id:c.id,mode,status:"FAILED",providerMs:0,localMs:null,localRefs:[],modelRefs:[],localMetrics:null,modelMetrics:null,queries:[]};
   try{
    const raw=await (mode==="meaning"?meaning!({question:c.query}):combined!({question:c.query,purpose:"auto",themes:[]}));
    row.providerMs=Math.round(performance.now()-t);
    const plan=mode==="meaning"?readMeaningOnly(raw):readPublicModelPlan(raw);
    if(!plan)throw Error("invalid_plan");
    const q=(raw as {queries:string[]}).queries;
    row.queries=q;
    const lt=performance.now();
    row.localRefs=local(q);
    row.localMs=Math.round(performance.now()-lt);
    row.localMetrics=metrics(row.localRefs,c.expected);
    if(mode==="combined"){row.modelRefs=addresses(raw);row.modelMetrics=metrics(row.modelRefs,c.expected)}
    row.status="OK";
   }catch(e){if(!row.providerMs)row.providerMs=Math.round(performance.now()-t);row.status=e instanceof Error&&["invalid_plan","model_unavailable","model_incomplete_output","model_invalid_output"].includes(e.message)?e.message:"request_failed";}
   rows.push(row);
   consecutive=row.status==="OK"?0:consecutive+1;
   save(consecutive>=3?"PROVIDER_FAILURE_LIMIT":rows.length===20?"COMPLETE":"IN_PROGRESS");
   console.log(JSON.stringify({id:row.id,mode:row.mode,status:row.status,providerMs:row.providerMs,localMs:row.localMs,localHit5:row.localMetrics?.hit5,modelHit5:row.modelMetrics?.hit5}));
   if(consecutive>=3)return;
   if(rows.length<20)await delay(1000);
  }
  if(i<cases.length-1)await delay(Math.max(0,20000-(performance.now()-start)));
 }
}
main().catch(()=>{console.error("paired benchmark failed");process.exitCode=1});
