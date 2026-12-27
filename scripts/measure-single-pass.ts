import {readFileSync,writeFileSync,renameSync,openSync,closeSync} from "node:fs";
import {setTimeout as delay} from "node:timers/promises";
import {createHash} from "node:crypto";
import {configuredSinglePass} from "../lib/model-provider";
import {evaluateSinglePass,localSemanticCandidates} from "../lib/single-pass";
import {readEvaluationCases} from "../lib/model-search-evaluation";
const ids=[1,12,18,22,31,41,51,61,71,80];
const fixture=readFileSync("fixtures/evaluation/public-search-100.tsv","utf8");
const out=process.argv[2];if(!out||!/^\/var\/tmp\/symphony-single-[a-zA-Z0-9-]+\.json$/.test(out))throw Error("new report path required");
const model=configuredSinglePass();if(!model)throw Error("provider not configured");
const rows:unknown[]=[];closeSync(openSync(out,"wx",0o600));
function save(stop:string){const temp=out+".next";writeFileSync(temp,JSON.stringify({stop,ids,fixtureSha256:createHash("sha256").update(fixture).digest("hex"),rows},null,2)+"\n",{flag:"wx",mode:0o600});renameSync(temp,out)}
async function main(){
 localSemanticCandidates(["любовь к ближнему"]);
 evaluateSinglePass("Можно ли молиться за врагов?",{queries:["любите врагов ваших"],references:["Matt.5.44"],themes:[],statements:[]});
 let failures=0;save("STARTED");
 for(const c of readEvaluationCases(fixture).filter(c=>ids.includes(c.id))){
  const t=performance.now();let providerMs=0;let row;
  try{
   const raw=await model!({question:c.query});
   providerMs=Math.round(performance.now()-t);
   const r=evaluateSinglePass(c.query,raw);
   const hit=(refs:string[])=>refs.slice(0,5).some(x=>c.expected.includes(x));
   row={id:c.id,question:c.query,providerMs,...r,hit5:hit(r.refs),localHit5:hit(r.localRefs),modelHit5:hit(r.modelRefs),totalMs:Math.round(performance.now()-t),raw};
   failures=0;
  }catch{row={id:c.id,question:c.query,status:"PROVIDER_FAILED",providerMs:Math.round(performance.now()-t)};failures++}
  rows.push(row);save(failures>=3?"FAILURE_LIMIT":rows.length===ids.length?"COMPLETE":"IN_PROGRESS");
  const {raw,...visible}=row as typeof row & {raw?:unknown};console.log(JSON.stringify(visible));
  if(failures>=3)return;
  if(rows.length<ids.length)await delay(Math.max(0,20000-(performance.now()-t)));
 }
}
main().catch(()=>{console.error("single pass benchmark failed");process.exitCode=1});
