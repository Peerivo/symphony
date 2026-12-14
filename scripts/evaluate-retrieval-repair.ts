import {readFileSync} from "node:fs";
import {retrieveScripture} from "../lib/concept-retrieval";
import {candidatePool} from "../lib/candidate-pool";
import {consensusSearch} from "../lib/consensus-search";
type C={id:string;query:string;expected:string[];context?:string[];split?:string};
const read=(f:string)=>JSON.parse(readFileSync(f,"utf8"));
const natural=read("fixtures/evaluation/natural-questions-v1.json") as C[];
const ext=read("fixtures/evaluation/external-questions-v1.json").cases as C[];
const ap=read("fixtures/apologetics/disputed-passages-v1.json").cases.map((c:any)=>({id:c.id,query:c.question,expected:c.disputedReferences,context:c.contextReferences})) as C[];
function run(cases:C[]){
 const rows=cases.map(c=>{
  const base=retrieveScripture(c.query),cons=consensusSearch(c.query,0,base),pool=candidatePool(c.query,base);
  const score=(refs:string[],k:number)=>{const a=refs.slice(0,k),n=c.expected.filter(x=>a.includes(x)).length;return {hit:Number(n>0),recall:n/c.expected.length,precision:n/k,contextRecall:c.context?.length?c.context.filter(x=>a.includes(x)).length/c.context.length:null}};
  const refs=pool.candidates.map(x=>x.osis);
  return {id:c.id,expected:c.expected,baseline:score(base.references,10),consensus:score(cons.references,10),union10:score(refs,10),union30:score(refs,30),union100:score(refs,100),candidates:refs.length,firstExpected:refs.findIndex(x=>c.expected.includes(x))+1};
 });
 const summary=Object.fromEntries(["baseline","consensus","union10","union30","union100"].map(k=>[k,Object.fromEntries(["hit","recall","precision"].map(m=>[m,rows.reduce((s,r)=>s+(r as any)[k][m],0)/rows.length]))]));
 return {count:rows.length,summary,rows};
}
console.log(JSON.stringify({version:1,method:"Same fixed top10 comparisons; larger candidate pool recall only, not final accuracy. No card lookup, expected refs, dense model or LLM in ranking. Existing non-independent qrels.",sets:{naturalHoldout:run(natural.filter(c=>c.split==="candidate-holdout")),external:run(ext),apologetic:run(ap)}},null,2));
