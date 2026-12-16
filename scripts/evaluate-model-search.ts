import {readFileSync,openSync,closeSync,writeFileSync,renameSync} from "node:fs";
import {createHash} from "node:crypto";
import {setTimeout as delay} from "node:timers/promises";
import {configuredCompactModel,configuredPublicPlanner} from "../lib/model-provider";
import {readEvaluationCases,evaluateModelCase,summarizeModelRows,type EvaluationRow} from "../lib/model-search-evaluation";
import {symphonyAnswerSkill} from "../lib/symphony-answer-skill";
const sha=(s:string)=>createHash("sha256").update(s).digest("hex");
async function main(){
 const source=readFileSync("fixtures/evaluation/public-search-100.tsv","utf8");
 const cases=readEvaluationCases(source);
 const manifest={fixtureSha256:sha(source),skillSha256:sha(symphonyAnswerSkill),cases:cases.length,positive:cases.filter(c=>c.expected.length).length,negative:cases.filter(c=>!c.expected.length).length};
 const args=process.argv.slice(2);
 if(!args.length||args.length===1&&args[0]==="--dry-run"){console.log(JSON.stringify({mode:"DRY_RUN",...manifest,providerCalls:0},null,2));return}
 if(args.length!==3||args[0]!=="--live"||!args[2].startsWith("/var/tmp/symphony-eval-")||!args[2].endsWith(".json")||!/^[a-zA-Z0-9._/-]+$/.test(args[2])||args[2].includes(".."))throw Error("usage: --live CASE_LIMIT /var/tmp/symphony-eval-NAME.json");
 const limit=Number(args[1]),approved=Number(process.env.SYMPHONY_EVAL_MAX_CASES??0);
 if(!Number.isInteger(limit)||limit<1||limit>100||!Number.isInteger(approved)||approved<limit)throw Error("evaluation quota not approved");
 const planner=configuredPublicPlanner(),model=configuredCompactModel();
 if(!planner||!model)throw Error("approved provider not configured");
 const out=args[2],tmp=out+".next",rows:EvaluationRow[]=[];
 // Refuse to overwrite existing evidence; checkpoint after every case.
 closeSync(openSync(out,"wx",0o600));
 const save=(stop:string)=>{writeFileSync(tmp,JSON.stringify({mode:"LIVE_CONFIGURED_PROVIDER",method:"Authored development cases; not independent theological review. Only synthetic benchmark questions; exact citation checks do not prove relevance.",...manifest,requested:limit,stop,summary:summarizeModelRows(rows),rows},null,2)+"\n",{mode:0o600,flag:"wx"});renameSync(tmp,out)};
 let consecutive=0;
 save("STARTED");
 for(const c of cases.slice(0,limit)){
  const start=Date.now();
  const r=await evaluateModelCase(c,planner,model);rows.push(r);
  consecutive=["MODEL_UNAVAILABLE","PLANNER_UNAVAILABLE"].includes(r.status)?consecutive+1:0;
  save(consecutive>=3?"PROVIDER_FAILURE_LIMIT":rows.length===limit?"COMPLETE":"IN_PROGRESS");
  console.log(JSON.stringify({id:c.id,status:r.status,calls:r.calls,elapsedMs:r.elapsedMs}));
  if(consecutive>=3)break;
  if(rows.length<limit)await delay(Math.max(0,20000-(Date.now()-start)));
 }
 console.log(JSON.stringify(summarizeModelRows(rows),null,2));
}
main().catch(e=>{console.error(e instanceof Error&&["evaluation quota not approved","approved provider not configured"].includes(e.message)?e.message:"evaluation failed; inspect approved runtime configuration and checkpoint");process.exitCode=1});
