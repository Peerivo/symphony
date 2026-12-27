import {explainDialogue} from "../../../lib/dialogue-answer";
import {nominate,channelMaterial} from "../../../lib/channel-selection";
import {dialogueSearch,prepareDialogue} from "../../../lib/dialogue-search";
import {safetySignal} from "../../../lib/dialogue-topics";
import {parseComparativeReference} from "../../../lib/interreligious";
import {configuredCompactModel,configuredPublicPlanner,configuredCompactSearchPlanner} from "../../../lib/model-provider";
import {modelFirstPublicSearch,publicSearchByModelAddresses,compactPublicAnswer} from "../../../lib/public-search";
import {indexedVerse} from "../../../lib/scripture-index";
import {fastPublicSearch} from "../../../lib/fast-retrieval";
import {readIntake,IntakeError,intakeFailure} from "../../../lib/intake";
export const runtime="nodejs";
let minute=0,count=0,aiCount=0;
export async function POST(request:Request){
 try{
  const body=await readIntake(request);
  const now=Math.floor(Date.now()/60000);if(now!==minute){minute=now;count=0;aiCount=0}
  if(++count>60)throw new IntakeError(429,"rate_limited");
  if(body.phase==="selection")return await nominate(body);
  if(Object.keys(body).some(k=>!["query","consent","phase","references","previousReferences"].includes(k))||("consent" in body&&body.consent!==true)||typeof body.query!=="string"||!body.query.trim()||body.query.length>300)throw new IntakeError(400,"query_invalid");
  const explain=body.phase==="explain";
  const answerOnly=body.phase==="answer";
  if(answerOnly){
   if(body.consent!==true||!Array.isArray(body.references)||body.references.length<1||body.references.length>16||!body.references.every(r=>typeof r==="string"&&!!indexedVerse(r)))throw new IntakeError(400,"query_invalid");
  }else if((explain?body.consent!==true:"phase" in body)||"references" in body)throw new IntakeError(400,"query_invalid");
  const previous=body.previousReferences??[];
  if(("previousReferences" in body&&(body.previousReferences===null||body.phase||body.consent))||
    !Array.isArray(previous)||previous.length>5||!previous.every(r=>typeof r==="string"&&!!indexedVerse(r)))throw new IntakeError(400,"context_invalid");
  if(safetySignal(body.query)||parseComparativeReference(body.query)){
   return Response.json(prepareDialogue(body.query),{headers:{"cache-control":"no-store"}});
  }
  const model=configuredCompactModel(),planner=configuredPublicPlanner();
  const fast=configuredCompactSearchPlanner();
  const available=!!model&&!!planner||!!fast;
  if(explain){
   if(!model)return Response.json({error:"model_unavailable"},{status:503,headers:{"cache-control":"no-store"}});
   if(aiCount>=3)throw new IntakeError(429,"rate_limited");
   aiCount++;
   const result=await dialogueSearch(body.query);
   if(!result)throw new IntakeError(400,"query_invalid");
   const aiAnswer=await explainDialogue(result,model);
   return Response.json({...result,aiAnswer,aiStatus:aiAnswer?.status??"INSUFFICIENT_EVIDENCE"},{headers:{"cache-control":"no-store"}});
  }
  if(answerOnly){
   if(!model||!fast)return Response.json({error:"model_unavailable"},{status:503,headers:{"cache-control":"no-store"}});
   if(aiCount>=3)throw new IntakeError(429,"rate_limited");
   const result=publicSearchByModelAddresses(body.query,body.references as string[]);
   if(!result)throw new IntakeError(400,"query_invalid");
   aiCount++;
   const aiAnswer=await compactPublicAnswer(result,model);
   return Response.json({...result,aiAnswer,aiStatus:aiAnswer?.status??"INSUFFICIENT_EVIDENCE"},{headers:{"cache-control":"no-store"}});
  }
  if(body.consent===true&&fast&&aiCount<3){
   aiCount++;
   const response=await fastPublicSearch(body.query,fast);
   if(!response)throw new IntakeError(400,"query_invalid");
   return Response.json(response,{headers:{"cache-control":"no-store"}});
  }
  if(body.consent===true&&model&&planner&&aiCount<3){
   aiCount++;
   const response=await modelFirstPublicSearch(body.query,planner,model);
   if(!response)throw new IntakeError(400,"query_invalid");
   return Response.json(response,{headers:{"cache-control":"no-store"}});
  }
  const result=await dialogueSearch(body.query,previous);
  if(!result)throw new IntakeError(400,"query_invalid");
  return Response.json({...result,channelEnabled:!result.inherited&&process.env.SYMPHONY_CHANNEL_INTAKE==="true",channelCard:result.answer&&!result.plan?channelMaterial(result,result.answer.text):null,aiAnswer:null,aiStatus:result.inherited||result.plan?"NOT_CONFIGURED":available?(body.consent===true?"RATE_LIMITED":"AVAILABLE"):"NOT_CONFIGURED"},{headers:{"cache-control":"no-store"}});
 }catch(e){return intakeFailure(e)}
}
