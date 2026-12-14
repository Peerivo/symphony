import {readFileSync} from "node:fs";
import {performance} from "node:perf_hooks";
import {retrieveScripture} from "../lib/concept-retrieval";
import {indexedVerse} from "../lib/scripture-index";
type Case={id:string;split:string;category:string;query:string;expected:string[];origin:string};
const path=process.argv[2]??"fixtures/evaluation/natural-questions-v1.json";
const cases=JSON.parse(readFileSync(path,"utf8")) as Case[];
if(new Set(cases.map(c=>c.id)).size!==cases.length||cases.some(c=>!c.expected.length||new Set(c.expected).size!==c.expected.length||c.expected.some(r=>!indexedVerse(r))))throw Error("invalid qrels");
const ks=[1,5,10];
const rows=cases.map(c=>{
 const start=performance.now(),ids=[...new Set(retrieveScripture(c.query).references)],elapsed=performance.now()-start;
 const hits=ids.map(id=>Number(c.expected.includes(id))),first=hits.indexOf(1);
 const metrics=Object.fromEntries(ks.flatMap(k=>{
 const n=hits.slice(0,k).reduce((a,b)=>a+b,0),dcg=hits.slice(0,k).reduce((a,b,i)=>a+b/Math.log2(i+2),0),ideal=Array.from({length:Math.min(k,c.expected.length)},(_,i)=>1/Math.log2(i+2)).reduce((a,b)=>a+b,0);
 return [[`hit@${k}`,Number(n>0)],[`recall@${k}`,n/c.expected.length],[`precision@${k}`,n/k],[`ndcg@${k}`,dcg/ideal]];
 }));
 return {...c,top:ids.slice(0,10),elapsedMs:elapsed,metrics:{...metrics,mrrAt10:first>=0&&first<10?1/(first+1):0}};
});
function summarize(group:typeof rows){
 const times=group.map(r=>r.elapsedMs).sort((a,b)=>a-b);
 return {count:group.length,...Object.fromEntries(Object.keys(rows[0].metrics).map(k=>[k,group.reduce((n,r)=>n+(r.metrics as Record<string,number>)[k],0)/group.length])),p50Ms:times[Math.floor(times.length*.5)],p95Ms:times[Math.min(times.length-1,Math.floor(times.length*.95))]};
}
console.log(JSON.stringify({version:1,method:"binary partial editorial qrels; unjudged treated as non-relevant; not independently reviewed",overall:summarize(rows),splits:Object.fromEntries([...new Set(rows.map(r=>r.split))].map(s=>[s,summarize(rows.filter(r=>r.split===s))])),categories:Object.fromEntries([...new Set(rows.map(r=>r.category))].map(s=>[s,summarize(rows.filter(r=>r.category===s))])),rows},null,2));
