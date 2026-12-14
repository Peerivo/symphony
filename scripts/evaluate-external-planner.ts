import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {retrieveScripture} from "../lib/concept-retrieval";
import {consensusSearch} from "../lib/consensus-search";
import {planSemanticSearch,plannerInput,plannerInstructions,type PlannerModel} from "../lib/semantic-planner";
import {configuredPlanner} from "../lib/model-provider";
import {indexedVerse} from "../lib/scripture-index";
import {concepts} from "../lib/scripture-concepts";
type Case={id:string;query:string;expected:string[];url:string};
const raw=readFileSync("fixtures/evaluation/external-questions-v1.json");
const fixture=JSON.parse(raw.toString()) as {cases:Case[];method:string};
const context={purpose:"auto",previousReferences:[]} as const;
const ctx={purpose:context.purpose,previousReferences:[] as string[]};
function score(expected:string[],refs:string[]){
 const hits=refs.slice(0,10).map(r=>Number(expected.includes(r))),n=hits.reduce((a,b)=>a+b,0),rank=hits.indexOf(1);
 return {hit1:Number(hits[0]===1),hit5:Number(hits.slice(0,5).includes(1)),hit10:Number(n>0),precision10:n/10,recall10:n/expected.length,mrr10:rank<0?0:1/(rank+1),ndcg10:hits.reduce((a,b,i)=>a+b/Math.log2(i+2),0)/expected.slice(0,10).reduce((a,_,i)=>a+1/Math.log2(i+2),0)};
}
async function main(){
 if(process.argv[2]==="--export-questions"){
  console.log(JSON.stringify({version:1,instructions:plannerInstructions,questions:fixture.cases.map(c=>({id:c.id,input:plannerInput(c.query,ctx)}))},null,2));return;
 }
 for(const c of fixture.cases)if(!c.expected.length||c.expected.some(r=>!indexedVerse(r)))throw Error("bad qrels "+c.id);
 let model:PlannerModel|null=null,plans:Record<string,unknown>|null=null,mode="BASELINE_ONLY";
 if(process.argv[2]==="--plans"&&process.argv[3]){plans=JSON.parse(readFileSync(process.argv[3],"utf8"));mode="SUPPLIED_PLANS_NOT_INDEPENDENTLY_VERIFIED";}
 else if(process.argv[2]==="--live"){model=configuredPlanner();if(!model)throw Error("planner not configured; explicit approved provider required");mode="LIVE_MODEL";}
 else if(process.argv.length!==2)throw Error("usage: --export-questions | --plans FILE | --live");
 const rows:{id:string;status:string;expected:string[];methods:Record<string,{refs:string[]}&ReturnType<typeof score>>}[]=[];
 for(const c of fixture.cases){
  const base=retrieveScripture(c.query),cons=consensusSearch(c.query,0,base);
  const plan=await planSemanticSearch(c.query,ctx,plans?async()=>plans![c.id]:model);
  const planned=plan.status==="MODEL"?retrieveScripture(c.query,ctx,[],12,{searchExpansion:plan.expansion}):base;
  const methods={baseline:base.references.slice(0,10),consensus:cons.references.slice(0,10),planned:planned.references.slice(0,10)};
  rows.push({id:c.id,status:plan.status,expected:c.expected,methods:Object.fromEntries(Object.entries(methods).map(([k,refs])=>[k,{refs,...score(c.expected,refs)}]))});
 }
 const metrics=Object.fromEntries(["baseline","consensus","planned"].map(k=>[k,Object.fromEntries(Object.keys(score(fixture.cases[0].expected,[])).map(m=>[m,rows.reduce((n,r)=>n+Number(r.methods[k][m as keyof ReturnType<typeof score>]),0)/rows.length]))]));
 console.log(JSON.stringify({version:1,mode,sourceSha256:createHash("sha256").update(raw).digest("hex"),conceptCount:concepts.length,method:fixture.method,metrics,rows},null,2));
}
main().catch(e=>{console.error(e);process.exitCode=1});
