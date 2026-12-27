import {configuredMeaningOnly,readMeaningOnly} from "../lib/model-provider";
async function main(){
 const question=process.argv[2]??"Можно ли молиться за врагов?";
 if(!question.trim()||question.length>300)throw Error("invalid question");
 const model=configuredMeaningOnly();
 if(!model)throw Error("meaning-only provider not configured");
 const t=performance.now();
 const raw=await model({question});
 const providerMs=Math.round(performance.now()-t);
 const result=readMeaningOnly(raw);
 console.log(JSON.stringify({mode:"MEANING_ONLY",providerMs,valid:!!result,result}));
 if(!result)process.exitCode=1;
}
main().catch(e=>{console.error(JSON.stringify({status:"FAILED",reason:e instanceof Error&&["invalid question","meaning-only provider not configured","model_unavailable","model_incomplete_output","model_invalid_output"].includes(e.message)?e.message:"request_failed"}));process.exitCode=1});
