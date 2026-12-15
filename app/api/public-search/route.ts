import {configuredCompactModel} from "../../../lib/model-provider";
import {publicSearch,compactPublicAnswer} from "../../../lib/public-search";
import {readIntake,IntakeError,intakeFailure} from "../../../lib/intake";
export const runtime="nodejs";
let minute=0,count=0,aiCount=0;
export async function POST(request:Request){
 try{
  const body=await readIntake(request);
  if(Object.keys(body).some(k=>!["query","consent"].includes(k))||("consent" in body&&body.consent!==true)||typeof body.query!=="string"||!body.query.trim()||body.query.length>300)throw new IntakeError(400,"query_invalid");
  const now=Math.floor(Date.now()/60000);if(now!==minute){minute=now;count=0;aiCount=0}
  if(++count>60)throw new IntakeError(429,"rate_limited");
  const result=publicSearch(body.query);
  if(!result)throw new IntakeError(400,"query_invalid");
  const model=configuredCompactModel();
  let aiAnswer=null,aiStatus=model?"AVAILABLE":"NOT_CONFIGURED";
  if(body.consent===true&&model&&!result.answer&&result.status==="FOUND"){
   if(aiCount>=3)aiStatus="RATE_LIMITED";
   else{aiCount++;aiAnswer=await compactPublicAnswer(result,model);aiStatus=aiAnswer?.status??"INSUFFICIENT_EVIDENCE"}
  }
  return Response.json({...result,aiAnswer,aiStatus},{headers:{"cache-control":"no-store"}});
 }catch(e){return intakeFailure(e)}
}
