import {readIntake,takeBudget,intakeFailure,IntakeError} from "../../../lib/intake";
import {research} from "../../../lib/research";
import {researchTopic,getResearchTopic} from "../../../lib/topic-research";
import {configuredModel} from "../../../lib/model-provider";
import {synthesize} from "../../../lib/answer";

export async function POST(request:Request){
 try{
  const body=await readIntake(request);
  if(body.consent!==true)throw new IntakeError(400,"consent_required");
  if(Object.keys(body).some(k=>!["consent","query","topicId"].includes(k))||Object.keys(body).length!==2)throw new IntakeError(400,"query_invalid");
  const isTopic=typeof body.topicId==="string";
  if(isTopic?!getResearchTopic(body.topicId as string):typeof body.query!=="string"||body.query.length>300)throw new IntakeError(400,"query_invalid");
  const model=configuredModel();
  if(!model)throw new IntakeError(503,"ai_disabled");
  await takeBudget("answer",5);
  const headers={"cache-control":"no-store"};
  if(isTopic){
   const pack=await researchTopic(body.topicId as string);
   if(!pack)throw new IntakeError(400,"topic_invalid");
   const groups=pack.topic.comparative?["ISLAM","ORTHODOX_CHRISTIANITY"].map(tradition=>pack.coverage.filter(c=>c.source.tradition===tradition).flatMap(c=>c.evidenceIds)):[];
   return Response.json({pack,answer:await synthesize(pack.topic.question,pack.evidence,model,groups)},{headers});
  }
  const pack=await research(body.query as string);
  if(!pack)throw new IntakeError(400,"query_invalid");
  return Response.json({pack,answer:await synthesize(body.query as string,pack.evidence,model)},{headers});
 }catch(error){return intakeFailure(error)}
}
