import {searchKnownQuestionIndex,questionEncoder} from "./known-question-index";
import {contrastQuestions} from "./question-contrast";
import {pendingQuestionFormulations} from "./known-answers";
import {eligibleKnownQuestion,safeKnownAnswer} from "./known-question-verifier";
import type {ResearchContext} from "./research-context";
export type QuestionShortlist=(q:string,context:ResearchContext)=>Promise<string[]|undefined>;
/** Operator-configured endpoint only. Call on the consent-gated route, never research-only. */
export function configuredQuestionShortlist(env:Record<string,string|undefined>=process.env,fetcher:typeof fetch=fetch,search=searchKnownQuestionIndex):QuestionShortlist|null{
 if(env.SYMPHONY_QUESTION_ENCODER_ENABLED!=="true"||!env.SYMPHONY_QUESTION_VECTOR_DIR||!env.SYMPHONY_QUESTION_ENCODER_ENDPOINT)return null;
 let url:URL;try{url=new URL(env.SYMPHONY_QUESTION_ENCODER_ENDPOINT)}catch{return null}
 if(url.protocol!=="https:"||url.username||url.password||url.search||url.hash||url.origin!==env.SYMPHONY_QUESTION_ENCODER_ALLOWED_ORIGIN)return null;
 const dir=env.SYMPHONY_QUESTION_VECTOR_DIR,delta=env.SYMPHONY_QUESTION_DELTA_DIR;
 return async(q,context)=>{
  const local=safeKnownAnswer(q,context);
  if(!eligibleKnownQuestion(q,context)||local?.status==="KNOWN_EDITORIAL_DRAFT")return undefined;
  try{
   const response=await fetcher(url.href,{method:"POST",headers:{"content-type":"application/json",...(env.SYMPHONY_QUESTION_ENCODER_API_KEY?{authorization:"Bearer "+env.SYMPHONY_QUESTION_ENCODER_API_KEY}:{})},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(6000),body:JSON.stringify({query:q,modelId:questionEncoder.modelId,revision:questionEncoder.revision})});
   if(!response.ok||!response.body)return undefined;
   const reader=response.body.getReader(),chunks:Uint8Array[]=[];let size=0;
   try{while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>50000){await reader.cancel();return undefined}chunks.push(value)}}finally{reader.releaseLock()}
   const ranked=search(dir,JSON.parse(Buffer.concat(chunks).toString("utf8")),delta);
   const contrast=contrastQuestions(q,ranked.protectedCandidates??ranked.candidates);
   const localIds=local?.status==="AMBIGUOUS"?local.choices.map(c=>c.id):[];
   // Until incremental vectors exist, keep unindexed cards visible to the verifier.
   const pending=ranked.pendingFormulations?pendingQuestionFormulations().map(([id])=>id):[];
   const ids=[...new Set([...contrast.candidates.map(c=>c.id),...localIds,...pending])];
   return ids.length<=100?ids:undefined;
  }catch{return undefined}
 };
}
