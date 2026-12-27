import {readFileSync} from "node:fs";
import {setTimeout as delay} from "node:timers/promises";
import {configuredCompactSearchPlanner} from "../lib/model-provider";
import {readCompactSearch,independentSearch,fastPublicSearch} from "../lib/fast-retrieval";
import {readEvaluationCases} from "../lib/model-search-evaluation";
const model=configuredCompactSearchPlanner();
if(!model)throw Error("provider not configured");
const rows=readEvaluationCases(readFileSync("fixtures/evaluation/public-search-100.tsv","utf8")).filter(r=>[1,22,41].includes(r.id));
async function main(){
 independentSearch(["любовь к ближнему"]);
 for(const c of rows){
  const t=performance.now();let providerMs=0;let data:unknown;
  try{
   data=await model!({question:c.query,purpose:"auto",themes:[]});providerMs=Math.round(performance.now()-t);
   const p=readCompactSearch(data);const r=await fastPublicSearch(c.query,async()=>data);
   const hit=(refs:readonly string[])=>refs.slice(0,5).some(x=>c.expected.includes(x));
   console.log(JSON.stringify({id:c.id,question:c.query,status:r?.aiStatus,providerMs,localMs:Math.round(performance.now()-t)-providerMs,localHit5:hit(p?.localRefs??[]),modelHit5:hit(p?.modelRefs??[]),mergedHit5:hit(p?.refs??[]),refs:p?.refs.slice(0,5),summaries:r?.directFeofan.filter(c=>c.summary).length,plan:data}));
  }catch{console.log(JSON.stringify({id:c.id,status:"PROVIDER_FAILED",providerMs:Math.round(performance.now()-t)}))}
  if(c!==rows.at(-1))await delay(Math.max(0,20000-(performance.now()-t)));
 }
}
main().catch(()=>{process.exitCode=1});
