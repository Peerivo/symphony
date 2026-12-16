import {configuredCompactModel,configuredPublicPlanner} from "../../../lib/model-provider";
import {publicSearch,modelFirstPublicSearch} from "../../../lib/public-search";
import {readIntake,IntakeError,intakeFailure} from "../../../lib/intake";
export const runtime="nodejs";
let minute=0,count=0,aiCount=0;
export async function POST(request:Request){
 try{
  const body=await readIntake(request);
  if(Object.keys(body).some(k=>!["query","consent"].includes(k))||("consent" in body&&body.consent!==true)||typeof body.query!=="string"||!body.query.trim()||body.query.length>300)throw new IntakeError(400,"query_invalid");
  const now=Math.floor(Date.now()/60000);if(now!==minute){minute=now;count=0;aiCount=0}
  if(++count>60)throw new IntakeError(429,"rate_limited");
  const model=configuredCompactModel(),planner=configuredPublicPlanner();
  const available=!!model&&!!planner;
  if(body.consent===true&&model&&planner&&aiCount<3){
   aiCount++;
   const response=await modelFirstPublicSearch(body.query,planner,model);
   if(!response)throw new IntakeError(400,"query_invalid");
   return Response.json(response,{headers:{"cache-control":"no-store"}});
  }
  const result=publicSearch(body.query);
  if(!result)throw new IntakeError(400,"query_invalid");
  return Response.json({...result,aiAnswer:null,aiStatus:available?(body.consent===true?"RATE_LIMITED":"AVAILABLE"):"NOT_CONFIGURED"},{headers:{"cache-control":"no-store"}});
 }catch(e){return intakeFailure(e)}
}
