import {readFileSync,writeFileSync,openSync,closeSync,renameSync} from "node:fs";
import {setTimeout as delay} from "node:timers/promises";
import {patristicSummarySources} from "../lib/patristic-texts";
import {configuredPatristicSummarizer} from "../lib/model-provider";
import {summaryBatches,validateSummaryBatch,type GeneratedSummary} from "../lib/patristic-summary-batch";
const fixture="fixtures/patristic/section-summaries-v1.json";
const existing=JSON.parse(readFileSync(fixture,"utf8")) as {version:number;records:{sectionId:string;sourceSha256:string;summary:string;status:string;method:string}[]};
const sources=patristicSummarySources(),byId=new Map(sources.map(s=>[s.sectionId,s]));
const ids=new Set(existing.records.filter(r=>byId.get(r.sectionId)?.sourceSha256===r.sourceSha256).map(r=>r.sectionId));
const pending=sources.filter(s=>!ids.has(s.sectionId)).sort((a,b)=>a.text.length-b.text.length||a.sectionId.localeCompare(b.sectionId));
const mode=process.argv[2]??"--dry-run";
const path=process.argv[3]??"";
const validPath=/^\/var\/tmp\/symphony-summary-[a-zA-Z0-9-]+\.json$/.test(path);
async function main(){
 if(mode==="--dry-run"){console.log(JSON.stringify({eligible:sources.length,existing:ids.size,pending:pending.length,batches:summaryBatches(pending).length}));return}
 if(!validPath)throw Error("report path required");
 if(mode==="--apply"){
  const report=JSON.parse(readFileSync(path,"utf8")) as {records:GeneratedSummary[]};
  if(!Array.isArray(report.records))throw Error("invalid report");
  const checked=validateSummaryBatch({records:report.records.map(r=>({sectionId:r.sectionId,summary:r.summary,anchor:r.anchor}))},sources).filter(r=>report.records.some(x=>x.sectionId===r.sectionId&&x.sourceSha256===r.sourceSha256)&&!ids.has(r.sectionId));
  if(!checked.length)throw Error("no new validated records");
  const old=existing.records.filter(r=>!checked.some(x=>x.sectionId===r.sectionId));
  const result={version:1,records:[...old,...checked].sort((a,b)=>a.sectionId.localeCompare(b.sectionId))};
  writeFileSync(fixture+".next",JSON.stringify(result,null,2)+"\n",{flag:"wx"});renameSync(fixture+".next",fixture);
  console.log(JSON.stringify({added:checked.length,total:result.records.length,pending:sources.length-result.records.length}));return
 }
 const limit=Number(process.argv[4]);
 if(mode!=="--live"||!Number.isInteger(limit)||limit<1||limit>50)throw Error("live limit 1..50 required");
 let httpStatus:number|null=null;
 const model=configuredPatristicSummarizer(process.env,async (input,init)=>{const response=await fetch(input,init);httpStatus=response.status;return response});if(!model)throw Error("summary provider not configured");
 const batches=summaryBatches(pending.slice(0,limit));
 closeSync(openSync(path,"wx",0o600));
 const records:GeneratedSummary[]=[],attempts:unknown[]=[];
 const save=(status:string)=>{writeFileSync(path+".next",JSON.stringify({status,records,attempts},null,2)+"\n",{flag:"wx",mode:0o600});renameSync(path+".next",path)};
 save("STARTED");let consecutive=0;
 for(const batch of batches){
  const t=performance.now();let accepted:GeneratedSummary[]=[];let failure:string|null=null;httpStatus=null;
  try{accepted=validateSummaryBatch(await model({records:batch.map(({sectionId,author,work,locator,text})=>({sectionId,author,work,locator,text}))}),batch)}catch(e){failure=e instanceof Error?e.name:"provider_error";}
  records.push(...accepted);consecutive=accepted.length?0:consecutive+1;
  const row={status:failure?"PROVIDER_FAILED":accepted.length===batch.length?"OK":"VALIDATION_PARTIAL",httpStatus,failure,requested:batch.length,accepted:accepted.length,missingIds:batch.filter(s=>!accepted.some(r=>r.sectionId===s.sectionId)).map(s=>s.sectionId),elapsedMs:Math.round(performance.now()-t),ids:accepted.map(r=>r.sectionId)};attempts.push(row);
  save(consecutive>=3?"FAILURE_LIMIT":"IN_PROGRESS");console.log(JSON.stringify(row));
  if(httpStatus===429){save("RATE_LIMITED");return}
  if(consecutive>=3)return;
  if(batch!==batches.at(-1))await delay(Math.max(0,20000-(performance.now()-t)));
 }
 save(records.length===batches.flat().length?"COMPLETE":"PARTIAL");
}
main().catch(e=>{console.error(e instanceof Error?e.message:"summary_job_failed");process.exitCode=1});
