import {indexedVerse} from "./scripture-index";
import {modelFirstPublicSearch,readPublicModelPlan} from "./public-search";
import type {PlannerModel} from "./semantic-planner";
import type {AnswerModel} from "./answer";
export function readEvaluationCases(tsv:string){
 const rows=tsv.trim().split(/\r?\n/).map((line,i)=>{
  const [group,query,raw,...extra]=line.split("\t");
  if(extra.length||!group||!query||!raw)throw Error("invalid evaluation case "+(i+1));
  const expected=raw==="-"?[]:raw.split(",");
  if(expected.some(x=>!indexedVerse(x)))throw Error("invalid expected address "+(i+1));
  return {id:i+1,group,query,expected};
 });
 if(rows.length!==100||new Set(rows.map(r=>r.query)).size!==100)throw Error("expected 100 distinct authored cases");
 return rows;
}
export type EvaluationCase=ReturnType<typeof readEvaluationCases>[number];
export async function evaluateModelCase(c:EvaluationCase,planner:PlannerModel,model:AnswerModel){
 const start=performance.now();
 let planned:string[]=[],supplied:string[]=[],calls=0,plannerMs=0,answerMs=0,invalidPlan=false;
 const r=await modelFirstPublicSearch(c.query,async input=>{
  calls++;const t=performance.now();
  try{const raw=await planner(input);const p=readPublicModelPlan(raw);invalidPlan=p===null;planned=p?.references??[];return raw}
  finally{plannerMs=Math.round(performance.now()-t)}
 },async input=>{
  calls++;const t=performance.now();
  supplied=input.evidence.filter(e=>e.kind==="SCRIPTURE").map(e=>e.locator);
  try{return await model(input)}finally{answerMs=Math.round(performance.now()-t)}
 });
 const refs=r?.scripture.map(e=>e.osis!)??[];
 const status=r?.aiStatus??"INVALID_QUERY";
 const text=r?.aiAnswer?.statements.map(s=>s.text).join("\n\n")??"";
 return {...c,planned,supplied,refs,status,text,calls,plannerMs,answerMs,invalidPlan,elapsedMs:Math.round(performance.now()-start),
  validAnswer:status==="DRAFT_AI",planHit3:planned.slice(0,3).some(x=>c.expected.includes(x)),evidenceHit:supplied.some(x=>c.expected.includes(x)),finalHit3:refs.slice(0,3).some(x=>c.expected.includes(x)),finalHit:refs.some(x=>c.expected.includes(x)),
  abstained:status==="INSUFFICIENT_EVIDENCE"&&!text,answerChars:text.length,review:"PENDING" as const};
}
export type EvaluationRow=Awaited<ReturnType<typeof evaluateModelCase>>;
export function summarizeModelRows(rows:EvaluationRow[]){
 const pos=rows.filter(r=>r.expected.length),neg=rows.filter(r=>!r.expected.length),topic=pos.filter(r=>!["reference","quote"].includes(r.group));
 const counts=(rs:EvaluationRow[])=>({total:rs.length,validAnswers:rs.filter(r=>r.validAnswer).length,planHit3:rs.filter(r=>r.planHit3).length,evidenceHit:rs.filter(r=>r.evidenceHit).length,finalHit3:rs.filter(r=>r.finalHit3&&r.validAnswer).length,finalHit:rs.filter(r=>r.finalHit&&r.validAnswer).length});
 const times=rows.map(r=>r.elapsedMs).sort((a,b)=>a-b);
 return {attempted:rows.length,calls:rows.reduce((n,r)=>n+r.calls,0),positive:counts(pos),thematic:counts(topic),negative:{total:neg.length,abstained:neg.filter(r=>r.abstained).length,generated:neg.filter(r=>r.validAnswer).length},errors:rows.filter(r=>["PLANNER_UNAVAILABLE","MODEL_UNAVAILABLE","INVALID_QUERY","CITATION_VALIDATION_FAILED"].includes(r.status)).length,latencyMs:{p50:times[Math.ceil(times.length*.5)-1]??null,p95:times[Math.ceil(times.length*.95)-1]??null},humanReviewed:0};
}
