import patristic from "../fixtures/evaluation/patristic-retrieval-v1.json";
import {prepareDialogue,rerank,shouldRank} from "../lib/dialogue-search";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {publicSearch,type PublicResult} from "../lib/public-search";
import {mergeSemantic} from "../lib/semantic-search";
import {indexedVerse,searchIndex} from "../lib/scripture-index";
import cases from "../fixtures/evaluation/public-holdout-v1.json";
import replay from "../experiments/results/public-holdout-ranks-20261227.json";

export function metrics(actual:string[],gold:string[],k=5){
 const refs=[...new Set(actual)].slice(0,k), relevant=new Set(gold);
 const hits=refs.map(r=>Number(relevant.has(r)));
 const n=hits.filter(Boolean).length;
 const dcg=(a:number[])=>a.reduce((s,h,i)=>s+h/Math.log2(i+2),0);
 return {hit:Number(n>0),precision:n/k,recall:n/relevant.size,mrr:n?1/(hits.indexOf(1)+1):0,
  ndcg:dcg(hits)/dcg(Array(Math.min(k,relevant.size)).fill(1))};
}
const verses=(r:PublicResult)=>r.scripture.flatMap(v=>v.osis?[v.osis]:[]);
const quantile=(a:number[],p:number)=>Number([...a].sort((a,b)=>a-b)[Math.floor(p*a.length)].toFixed(2));
const avg=(a:number[])=>Number((a.reduce((s,n)=>s+n,0)/a.length).toFixed(5));
function measure(){
 const file=readFileSync("fixtures/evaluation/public-holdout-v1.json");
 assert.equal(createHash("sha256").update(file).digest("hex"),replay.sha256);
 assert.equal(cases.cases.length,replay.rows.length);
 assert.equal(new Set(cases.cases.map(c=>c.query)).size,cases.cases.length);
 const answered:number[]=[];
 const rows:Record<string,ReturnType<typeof metrics>[]>={},times:Record<string,number[]>={};
 const totals:Record<string,{answers:number,verses:number,exact:number,linkedCommentaryHits:number}>={};
 publicSearch("Ин. 3:16");
 for(const [i,c] of cases.cases.entries()){
  const {rank,ms}=replay.rows[i];
  assert.ok(c.refs.length&&c.refs.every(indexedVerse));
  assert.ok(!rank.questions.some(h=>h.exact));
  function run(name:string,fn:()=>PublicResult|string[],remote:number|(()=>number)=0){
   const start=performance.now(),out=fn();
   (times[name]??=[]).push(performance.now()-start+(typeof remote==="function"?remote():remote));
   (rows[name]??=[]).push(metrics(Array.isArray(out)?out:verses(out),c.refs));
   if(Array.isArray(out))return;
   const t=totals[name]??={answers:0,verses:0,exact:0,linkedCommentaryHits:0};
   t.answers+=Number(!!out.answer);
   if(name==="dialogue"&&out.answer)answered.push(i+1);
   t.verses+=out.scripture.length;
   t.exact+=out.scripture.filter(v=>v.osis&&indexedVerse(v.osis)?.text===v.text).length;
   t.linkedCommentaryHits+=Number(out.catalogue.some(x=>c.refs.includes(x.reference))||out.directFeofan.some(x=>x.matchedReferences.some(r=>c.refs.includes(r))));
  }
  run("bm25",()=>searchIndex(c.query).map(v=>v.osis));
  run("e5",()=>rank.contextual.map(v=>String(v[0])),ms);
  run("local",()=>publicSearch(c.query)!);
  let vectorTime=0;
  run("dialogue",()=>{
   const base=prepareDialogue(c.query)!;
   if(!shouldRank(base))return base;
   vectorTime=ms;
   return rerank(base,rank);
  },()=>vectorTime);
  run("v3",()=>mergeSemantic(publicSearch(c.query)!,rank),ms);
 }
 const gains=rows.dialogue.filter((r,i)=>r.hit>rows.v3[i].hit).length;
 const losses=rows.dialogue.filter((r,i)=>r.hit<rows.v3[i].hit).length;
 const development=patristic.cases.map(c=>{
  const r=prepareDialogue(c.query)!;
  const refs=[...new Set([...r.directFeofan.map(x=>x.id),...r.patristicTexts.map(x=>x.parent),...r.summaryCandidates.map(x=>x.id)])];
  return {id:c.id,expected:c.expected.length,hit:c.expected.length?metrics(refs,c.expected).hit:null,returned:refs.length};
 });
 return {count:cases.cases.length,k:5,sha256:replay.sha256,gains,losses,answered,development,results:Object.fromEntries(Object.entries(rows).map(([name,rs])=>[name,{
  ...Object.fromEntries((Object.keys(rs[0]) as (keyof typeof rs[0])[]).map(k=>[k,avg(rs.map(r=>r[k]))])),
  p50ms:quantile(times[name],.5),p95ms:quantile(times[name],.95),...totals[name]}]))};
}
if(process.argv[1]?.endsWith("evaluate-dialogue.ts"))console.log(JSON.stringify(measure(),null,2));
