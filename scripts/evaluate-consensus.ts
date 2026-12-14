import {readFileSync} from "node:fs";
import {performance} from "node:perf_hooks";
import {retrieveScripture} from "../lib/concept-retrieval";
import {consensusSearch} from "../lib/consensus-search";
import {passageWindows} from "../lib/passage-search";
import {searchIndex,searchSparseVectors} from "../lib/scripture-index";
import {searchPassages} from "../lib/passage-search";
type C={id:string;query:string;expected:string[];split:string};
const cases=JSON.parse(readFileSync("fixtures/evaluation/natural-questions-v1.json","utf8")) as C[];
const t=performance.now(),windows=passageWindows().windows.length,buildMs=performance.now()-t;
function metric(c:C,refs:string[]){const hits=refs.slice(0,10).map(r=>Number(c.expected.includes(r))),n=hits.reduce((a,b)=>a+b,0),rank=hits.indexOf(1);return {hit1:Number(hits[0]===1),hit5:Number(hits.slice(0,5).includes(1)),hit10:Number(n>0),precision10:n/10,recall10:n/c.expected.length,mrr10:rank<0?0:1/(rank+1),ndcg10:hits.reduce((a,b,i)=>a+b/Math.log2(i+2),0)/c.expected.slice(0,10).reduce((a,_,i)=>a+1/Math.log2(i+2),0)}}
const methods={bm25:(q:string)=>searchIndex(q,10).map(v=>v.osis),sparse:(q:string)=>searchSparseVectors(q,10).map(v=>v.osis),passages:(q:string)=>searchPassages(q,10),current:(q:string)=>retrieveScripture(q).references,...Object.fromEntries([0,1,2,4,6].map(n=>["consensus"+n,(q:string)=>consensusSearch(q,n).references]))};
const rows=cases.map(c=>({id:c.id,split:c.split,query:c.query,expected:c.expected,methods:Object.fromEntries(Object.entries(methods).map(([name,fn])=>{const t=performance.now(),refs=fn(c.query).slice(0,10);return [name,{refs,ms:performance.now()-t,...metric(c,refs)}]}))}));
function summarize(rs:typeof rows){return Object.fromEntries(Object.keys(methods).map(name=>{const a=rs.map(r=>r.methods[name]);return [name,{...Object.fromEntries(Object.keys(metric(cases[0],[])).map(k=>[k,a.reduce((n,r)=>n+Number(r[k as keyof typeof r]),0)/a.length])),p95Ms:a.map(r=>r.ms).sort((a,b)=>a-b)[Math.floor(a.length*.95)]}]}))}
console.log(JSON.stringify({version:1,method:"fixed top 10, incomplete non-independent editorial labels; empty positions count as misses",windows,buildMs,splits:Object.fromEntries(["all","development","candidate-holdout"].map(s=>[s,summarize(rows.filter(r=>s==="all"||r.split===s))])),rows},null,2));
