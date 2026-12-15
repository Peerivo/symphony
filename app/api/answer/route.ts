import {patristicResearch,patristicDraftEvidence,directFeofanEvidence} from "../../../lib/patristic-texts";
import {patristicCatalogueLinks} from "../../../lib/patristic-catalogue";
import {configuredQuestionShortlist} from "../../../lib/question-encoder-provider";
import {safeKnownAnswer,verifyKnownQuestion} from "../../../lib/known-question-verifier";
import {readResearchOptions} from "../../../lib/research-options";
import {dialogueGoal} from "../../../lib/dialogue-plan";
import {configuredAzbyka} from "../../../lib/azbyka-provider";
import {withAzbyka,isDepth,researchDepths} from "../../../lib/federated-research";
import {readIntake,takeBudget,intakeFailure,IntakeError} from "../../../lib/intake";
import {contextualResearch} from "../../../lib/contextual-research";
import {readResearchContext} from "../../../lib/research-context";
import {researchTopic,getResearchTopic} from "../../../lib/topic-research";
import {planSemanticSearch} from "../../../lib/semantic-planner";
import {configuredModel,configuredPlanner,configuredQuestionVerifier} from "../../../lib/model-provider";
import {synthesize} from "../../../lib/answer";

export async function POST(request:Request){
 try{
  const body=await readIntake(request);
  if(body.consent!==true)throw new IntakeError(400,"consent_required");
  if(Object.keys(body).some(k=>!["consent","query","topicId","depth","context","searchExpansion","consensusRounds"].includes(k))||Number("query" in body)+Number("topicId" in body)!==1||(body.depth!==undefined&&!isDepth(body.depth)))throw new IntakeError(400,"query_invalid");
  const context=readResearchContext(body.context);
    const options=readResearchOptions(body);
    if(!options||("topicId" in body&&(body.searchExpansion!==undefined||body.consensusRounds!==undefined)))throw new IntakeError(400,"search_options_invalid");
  if(!context||("topicId" in body&&body.context!==undefined))throw new IntakeError(400,"context_invalid");
  const isTopic=typeof body.topicId==="string";
  if(isTopic?!getResearchTopic(body.topicId as string):typeof body.query!=="string"||body.query.length>300)throw new IntakeError(400,"query_invalid");
  if(!isTopic&&body.searchExpansion===undefined&&body.consensusRounds===undefined){
   const known=safeKnownAnswer(body.query as string,context);
   if(known?.status==="KNOWN_EDITORIAL_DRAFT"){
    await takeBudget("answer",5);
    return Response.json({pack:{knownAnswer:known,...patristicResearch(known.question,known.references,3),patristicCatalogue:patristicCatalogueLinks(known.references),evidence:known.evidence,evidenceStatus:"EVIDENCE_FOUND",indexStatus:"AVAILABLE"},semanticPlanning:{status:"KNOWN_ANSWER"},answer:{status:"KNOWN_EDITORIAL_DRAFT",statements:[]}},{headers:{"cache-control":"no-store"}});
   }
  }
  const model=configuredModel();
  if(!model)throw new IntakeError(503,"ai_disabled");
  await takeBudget("answer",5);
  const headers={"cache-control":"no-store"};
  const depth=isDepth(body.depth)?body.depth:"compact";
  const provider=configuredAzbyka(()=>takeBudget("azbyka",6));
  if(isTopic){
   const base=await researchTopic(body.topicId as string);
   if(!base)throw new IntakeError(400,"topic_invalid");
   const pack=await withAzbyka(base,base.topic.question,depth,provider,base.coverage.filter(c=>c.source.kind==="BIBLE_REFERENCE").map(c=>c.source.label));
   const groups=pack.topic.comparative?["ISLAM","ORTHODOX_CHRISTIANITY"].map(tradition=>pack.coverage.filter(c=>c.source.tradition===tradition).flatMap(c=>c.evidenceIds)):[];
   return Response.json({pack,answer:await synthesize(pack.topic.question,pack.evidence,model,groups,researchDepths[depth].bytes)},{headers});
  }
  if(body.searchExpansion===undefined&&body.consensusRounds===undefined){
   const verifier=configuredQuestionVerifier();
   const shortlist=verifier?await configuredQuestionShortlist()?.(body.query as string,context):undefined;
   const verification=await verifyKnownQuestion(body.query as string,context,verifier,shortlist);
   if(verification.status==="PROPOSED")return Response.json({pack:{knownAnswer:verification.answer,evidence:[],evidenceStatus:"INSUFFICIENT_EVIDENCE",indexStatus:"AVAILABLE"},semanticPlanning:{status:"KNOWN_QUESTION_PROPOSED"},answer:{status:"KNOWN_QUESTION_PROPOSED",statements:[]}},{headers});
  }
  // User already consented to model processing on this route. Never send queries from research-only API.
  const semanticPlan=body.searchExpansion===undefined?await planSemanticSearch(body.query as string,context,configuredPlanner()):null;
  const planned=semanticPlan?.status==="MODEL"?{...options,searchExpansion:semanticPlan.expansion}:options;
  const pack=await contextualResearch(body.query as string,context,depth,provider,undefined,undefined,planned);
  if(!pack)throw new IntakeError(400,"query_invalid");
  const pilot=process.env.SYMPHONY_PATRISTIC_DRAFT_ENABLED==="true"&&"patristicTexts" in pack&&pack.patristicTexts?[...("directFeofan" in pack&&pack.directFeofan?directFeofanEvidence(pack.directFeofan.sections):[]),...patristicDraftEvidence(pack.patristicTexts)].slice(0,2):[];
  const combined=[...pack.evidence,...pilot];
  const required=pilot.length?[pilot.map(e=>e.id)]:[];
  return Response.json({pack:{...pack,evidence:combined},semanticPlanning:semanticPlan?{status:semanticPlan.status,themes:semanticPlan.themes}: {status:"CALLER_HINTS"},answer:await synthesize(body.query as string,combined,model,required,researchDepths[depth].bytes,dialogueGoal(body.query as string,context))},{headers});
 }catch(error){return intakeFailure(error)}
}
