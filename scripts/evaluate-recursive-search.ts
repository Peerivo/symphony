import {readFileSync} from "node:fs";
import {performance} from "node:perf_hooks";
import {retrieveScripture} from "../lib/concept-retrieval";
import {indexedEvidence,indexedVerse} from "../lib/scripture-index";
import {expandResearch} from "../lib/recursive-research";
import {recursiveResolver} from "../lib/recursive-knowledge";
type Case={id:string;split:string;query:string;expected:string[]};
async function main(){
 const cases=JSON.parse(readFileSync("fixtures/evaluation/natural-questions-v1.json","utf8")) as Case[];
 type Metrics={hit:number;recall:number;size:number};
 const rows:{id:string;split:string;base:Metrics;deep:Metrics;elapsedMs:number;visited:number;secondHop:boolean;added:string[]}[]=[];
 for(const c of cases){
  if(!c.expected.length||c.expected.some(r=>!indexedVerse(r)))throw Error("invalid qrels");
  const refs=retrieveScripture(c.query).references;
  const initial=refs.flatMap(r=>{const e=indexedEvidence(r);return e?[e]:[]});
  const t=performance.now();
  const deep=await expandResearch(initial,refs,"deep",recursiveResolver(true,false));
  const before=initial.map(e=>e.osis!),after=deep.evidence.flatMap(e=>e.osis?[e.osis]:[]);
  const metrics=(ids:string[])=>{const hits=c.expected.filter(r=>ids.includes(r)).length;return {hit:Number(hits>0),recall:hits/c.expected.length,size:ids.length}};
  rows.push({id:c.id,split:c.split,base:metrics(before),deep:metrics(after),elapsedMs:performance.now()-t,visited:deep.trace.steps.length,secondHop:deep.trace.steps.some(s=>s.level===2),added:after.filter(r=>!before.includes(r))});
 }
 const summarize=(rs:typeof rows)=>({count:rs.length,baseHit:rs.reduce((n,r)=>n+r.base.hit,0)/rs.length,deepHit:rs.reduce((n,r)=>n+r.deep.hit,0)/rs.length,baseRecall:rs.reduce((n,r)=>n+r.base.recall,0)/rs.length,deepRecall:rs.reduce((n,r)=>n+r.deep.recall,0)/rs.length,baseMeanSize:rs.reduce((n,r)=>n+r.base.size,0)/rs.length,deepMeanSize:rs.reduce((n,r)=>n+r.deep.size,0)/rs.length,secondHopCases:rs.filter(r=>r.secondHop).length,additionalP95Ms:rs.map(r=>r.elapsedMs).sort((a,b)=>a-b)[Math.floor(rs.length*.95)]});
 console.log(JSON.stringify({version:1,method:"Offline root top 12 versus expanded evidence up to 24; unequal candidate counts, not a rank or answer-quality comparison; partial non-independent editorial qrels; no DB, external provider or dense model",overall:summarize(rows),splits:Object.fromEntries([...new Set(rows.map(r=>r.split))].map(s=>[s,summarize(rows.filter(r=>r.split===s))])),rows},null,2));
}
main().catch(e=>{console.error(e);process.exitCode=1});
