import {selectionWriter} from "./selection-writer";
import {readFileSync,writeFileSync,renameSync,mkdirSync,existsSync} from "node:fs";
import {join} from "node:path";
import {setTimeout as delay} from "node:timers/promises";
import {configuredPatristicSummarizer,configuredCompactSearchPlanner,configuredCompactModel} from "../lib/model-provider";
import {patristicSummarySources} from "../lib/patristic-texts";
import {summaryBatches,validateSummaryBatch,type GeneratedSummary} from "../lib/patristic-summary-batch";
import {readCompactSearch} from "../lib/fast-retrieval";
import {publicSearch,publicSearchByModelAddresses,compactPublicAnswer} from "../lib/public-search";
const root=process.env.SYMPHONY_WORKER_STATE??"/var/lib/peerivo/symphony-worker";
const limit=50,deadline=Date.now()+Number(process.env.SYMPHONY_WORKER_BUDGET_MS??600000);
mkdirSync(root,{recursive:true,mode:0o700});
function load<T>(name:string,fallback:T):T{const p=join(root,name);return existsSync(p)?JSON.parse(readFileSync(p,"utf8")):fallback}
function save(name:string,data:unknown){const p=join(root,name);writeFileSync(p+".next",JSON.stringify(data,null,2)+"\n",{mode:0o600});renameSync(p+".next",p)}
type Q={id:string;question:string;sourceUrl:string;sourceId:string;status:string;attempts:number;nextAt?:number;plan?:{queries:string[];themes:string[];references:string[]};answer?:string;citations?:unknown[];references?:string[]};
type Sample={kind:"summary"|"question";id:string;title:string;text:string;url:string;references?:string[]};
const queue=load("questions.json",{version:1,items:[] as Q[]});
const stage=load("summaries.json",{version:1,records:[] as GeneratedSummary[]});
const cooldown=load("provider-state.json",{nextAt:0,lastStatus:0});
const report={id:new Date().toISOString().replace(/[^0-9]/g,""),status:"RUNNING",summaryAdded:0,questionAdded:0,samples:[] as Sample[],failures:[] as string[]};
const checkpoint=()=>save("last-run.json",report);
let rateLimited=false;
async function ready(){
 if(rateLimited||Date.now()+Math.max(0,cooldown.nextAt-Date.now())+65000>deadline)throw Error("cycle_budget");
 await delay(Math.max(0,cooldown.nextAt-Date.now()));
}
const fetcher:typeof fetch=async (input,init)=>{
 cooldown.nextAt=Date.now()+30000;save("provider-state.json",cooldown);
 const response=await fetch(input,init);cooldown.lastStatus=response.status;
 if(response.status===429){
  rateLimited=true;const raw=response.headers.get("retry-after");const parsed=raw?(Number.isFinite(Number(raw))?Number(raw)*1000:Date.parse(raw)-Date.now()):0;
  cooldown.nextAt=Date.now()+Math.max(900000,Number.isFinite(parsed)?parsed:0);
 }
 save("provider-state.json",cooldown);return response;
};
const summarizer=configuredPatristicSummarizer(process.env,fetcher),planner=configuredCompactSearchPlanner(process.env,fetcher),answerer=configuredCompactModel(process.env,fetcher);
const sources=patristicSummarySources(),sourceMap=new Map(sources.map(s=>[s.sectionId,s]));
// Read the current editorial checkout's fixture, but do not modify that checkout.
const published=JSON.parse(readFileSync(process.env.SYMPHONY_EDITORIAL_FIXTURE??"fixtures/patristic/section-summaries-v1.json","utf8")) as {records:GeneratedSummary[]};
const present=new Set([...published.records,...stage.records].filter(r=>sourceMap.get(r.sectionId)?.sourceSha256===r.sourceSha256).map(r=>r.sectionId));
const pending=sources.filter(s=>!present.has(s.sectionId)).sort((a,b)=>a.text.length-b.text.length||a.sectionId.localeCompare(b.sectionId));
const batches=summaryBatches(pending.slice(0,limit));
let b=0;
function add(s:Sample){report.samples.push(s);checkpoint()}
async function summaries(){
 if(!summarizer||b>=batches.length||rateLimited||report.summaryAdded+report.questionAdded>=limit)return;
 const batch=batches[b++].slice(0,limit-report.summaryAdded-report.questionAdded);
 try{
  await ready();
  const result=validateSummaryBatch(await summarizer({records:batch.map(({sectionId,author,work,locator,text})=>({sectionId,author,work,locator,text}))}),batch);
  for(const r of result){
   if(present.has(r.sectionId))continue;
   present.add(r.sectionId);stage.records.push(r);save("summaries.json",stage);report.summaryAdded++;
   const src=sourceMap.get(r.sectionId)!;const section=JSON.parse(readFileSync("fixtures/patristic/"+(src.sectionId.startsWith("feofan1881-")?"feofan-1881":"feofan-1863")+"/sections.json","utf8")).find((x:{id:string})=>x.id===src.sectionId);
   add({kind:"summary",id:r.sectionId,title:src.author+" · "+src.locator,text:r.summary,url:section.url});
  }
  if(result.length<batch.length)report.failures.push("summary_partial:"+result.length+"/"+batch.length);
 }catch{report.failures.push(rateLimited?"provider_429":"summary_unavailable")}
 checkpoint();
}
async function question(q:Q){
 if(!planner||!answerer||rateLimited||report.summaryAdded+report.questionAdded>=limit)return;
 q.attempts++;
 try{
  const local=publicSearch(q.question);
  if(local?.answer){q.status="DUPLICATE_KNOWN";return}
  if(!q.plan){
   await ready();
   const raw=await planner({question:q.question,purpose:"auto",themes:[]});
   const plan=readCompactSearch(raw);
   if(!plan?.refs.length){q.status="REVIEW_REQUIRED";return}
   q.plan={queries:plan.queries,themes:(raw as {themes:string[]}).themes,references:plan.refs};save("questions.json",queue);
  }
  const result=publicSearchByModelAddresses(q.question,q.plan.references,q.plan.queries);
  if(result)await ready();
  const a=result?await compactPublicAnswer(result,answerer):null;
  if(a?.status!=="DRAFT_AI"||!a.statements.length){q.nextAt=Date.now()+3600000;if(q.attempts>=3&&!rateLimited)q.status="REVIEW_REQUIRED";report.failures.push(rateLimited?"provider_429":"answer_not_validated");return}
  q.answer=a.statements.map(s=>s.text).join("\n");q.citations=a.statements.flatMap(s=>s.sources);q.references=q.plan.references;q.status="DRAFT";report.questionAdded++;
  save("questions.json",queue);add({kind:"question",id:q.id,title:q.question,text:q.answer,url:q.sourceUrl,references:q.references.slice(0,5)});
 }catch{q.nextAt=Date.now()+3600000;report.failures.push(rateLimited?"provider_429":"question_unavailable")}
 finally{save("questions.json",queue);checkpoint()}
}
async function main(){
 checkpoint();
 if(!summarizer||!planner||!answerer){report.status="MODEL_NOT_CONFIGURED";checkpoint();return}
 // Alternate question and commentary batches. Persist every accepted result.
 if(cooldown.nextAt>deadline){report.status="COOLDOWN";checkpoint();return}
 const writer=join(process.env.CREDENTIALS_DIRECTORY??"/nonexistent","writer-key");
 if(process.env.SYMPHONY_CHANNEL_WRITER==="true"&&existsSync(writer)){
  try{await selectionWriter(readFileSync(writer,"utf8").trim(),planner,answerer,ready)}
  catch{report.failures.push("selection_unavailable")}
 }
 const qs=queue.items.filter(q=>q.status==="PENDING"&&(!q.nextAt||q.nextAt<=Date.now())).slice(0,limit);
 let i=0;
 while(!rateLimited&&Math.max(Date.now(),cooldown.nextAt)+65000<deadline&&report.summaryAdded+report.questionAdded<limit&&(i<qs.length||b<batches.length)){
  if(i<qs.length)await question(qs[i++]);
  if(!rateLimited&&Date.now()+65000<deadline&&b<batches.length)await summaries();
 }
 report.status=rateLimited?"RATE_LIMITED":report.summaryAdded+report.questionAdded===limit?"COMPLETE":!pending.length&&!qs.length?"EMPTY":"PARTIAL";checkpoint();save("run-"+report.id+".json",report);
 console.log(JSON.stringify({id:report.id,status:report.status,summaryAdded:report.summaryAdded,questionAdded:report.questionAdded,failures:report.failures}));
}
main().catch(()=>{report.status="FAILED";checkpoint();process.exitCode=1});
