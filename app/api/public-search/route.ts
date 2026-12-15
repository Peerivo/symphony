import {publicSearch} from "../../../lib/public-search";
import {readIntake,IntakeError,intakeFailure} from "../../../lib/intake";
export const runtime="nodejs";
let minute=0,count=0;
export async function POST(request:Request){
 try{
  const body=await readIntake(request);
  if(Object.keys(body).length!==1||typeof body.query!=="string"||!body.query.trim()||body.query.length>300)throw new IntakeError(400,"query_invalid");
  const now=Math.floor(Date.now()/60000);if(now!==minute){minute=now;count=0}
  if(++count>60)throw new IntakeError(429,"rate_limited");
  const result=publicSearch(body.query);
  if(!result)throw new IntakeError(400,"query_invalid");
  return Response.json(result,{headers:{"cache-control":"no-store"}});
 }catch(e){return intakeFailure(e)}
}
