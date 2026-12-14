import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {indexedVerse} from "../lib/scripture-index";
type Case={id:string;query:string;expected:string[]};
type Result={sourceSha256:string;rows:{id:string;methods:Record<string,{refs:string[]}>}[]};
const sha=(s:string|Buffer)=>createHash("sha256").update(s).digest("hex");
const raw=readFileSync("fixtures/evaluation/external-questions-v1.json");
const fixture=JSON.parse(raw.toString()) as {cases:Case[]};
const result=JSON.parse(readFileSync(process.argv[2],"utf8")) as Result;
if(result.sourceSha256!==sha(raw))throw Error("fixture mismatch");
const rows=fixture.cases.map(c=>{
 const r=result.rows.find(x=>x.id===c.id);if(!r)throw Error("missing question");
 const refs=[...new Set(Object.values(r.methods).flatMap(m=>m.refs.slice(0,10)))];
 const items=refs.map(ref=>{
  const v=indexedVerse(ref);if(!v)throw Error("invalid candidate");
  return {id:sha(c.id+"|"+ref).slice(0,16),reference:ref,text:v.text};
 }).sort((a,b)=>a.id.localeCompare(b.id));
 return {id:c.id,question:c.query,items};
});
if(!process.argv[3]){
 console.log(JSON.stringify({version:1,instructions:"Independent relevance review. No system names, ranks or expected labels. Grade every candidate: 0 irrelevant; 1 adjacent but weak; 2 directly relevant; 3 central to the question. Use context if needed. Do not equate retrieval relevance with doctrinal correctness. Return JSON mapping each item ID to integer 0..3. Do not invent missing references.",questions:rows},null,2));
}else{
 const grades=JSON.parse(readFileSync(process.argv[3],"utf8")) as Record<string,number>;
 const keys=rows.flatMap(r=>r.items.map(i=>i.id));
 if(Object.keys(grades).length!==keys.length||keys.some(id=>!Number.isInteger(grades[id])||grades[id]<0||grades[id]>3))throw Error("incomplete or invalid independent grades");
 const names=Object.keys(result.rows[0].methods);
 const dcg=(a:number[])=>a.slice(0,10).reduce((s,g,i)=>s+(2**g-1)/Math.log2(i+2),0);
 const report=Object.fromEntries(names.map(name=>{
  const scores=rows.map(r=>{
   const actual=result.rows.find(x=>x.id===r.id)!.methods[name].refs.slice(0,10);
   const v=actual.map(ref=>grades[sha(r.id+"|"+ref).slice(0,16)]);
   const ideal=dcg(r.items.map(i=>grades[i.id]).sort((a,b)=>b-a));
   return {ndcg:ideal?dcg(v)/ideal:0,precision:v.filter(g=>g>=2).length/10};
  });
  return [name,{ndcg10:scores.reduce((a,b)=>a+b.ndcg,0)/scores.length,precision10:scores.reduce((a,b)=>a+b.precision,0)/scores.length}];
 }));
 console.log(JSON.stringify({version:1,method:"Blind pooled candidate relevance; relative to judged pool only; reviewer independence not established by script",reviewSha256:sha(JSON.stringify(grades)),report},null,2));
}
