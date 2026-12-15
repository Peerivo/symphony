import {contrastQuestions} from "../lib/question-contrast";
import {searchKnownQuestionIndex} from "../lib/known-question-index";
import {eligibleKnownQuestion,safeKnownAnswer} from "../lib/known-question-verifier";
import {validateSynthesis} from "../lib/answer";
import {readSkillInput,scriptureSkill} from "../lib/scripture-skill";
import {searchDenseIndex} from "../lib/dense-scripture-index";
async function main(){
 let size=0;const chunks:Buffer[]=[];
 for await(const chunk of process.stdin){const b=Buffer.from(chunk);size+=b.length;if(size>65536)throw Error("input_too_large");chunks.push(b)}
 const raw=JSON.parse(Buffer.concat(chunks).toString("utf8"));
 if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("invalid_input");
 const {queryEmbedding,questionEmbedding,answer,...rest}=raw,input=readSkillInput(rest);
 if(!input)throw Error("invalid_input");
 let rank:unknown;
 if(queryEmbedding!==undefined){
  if(!process.env.SYMPHONY_VECTOR_DIR)throw Error("dense_index_not_configured");
  rank=searchDenseIndex(process.env.SYMPHONY_VECTOR_DIR,queryEmbedding);
 }
 const context=input.context??{purpose:"auto",previousReferences:[]};
 const local=input.topicId?null:safeKnownAnswer(input.query,context);
 let questionCandidates;
 if(questionEmbedding!==undefined&&!input.topicId&&local?.status!=="KNOWN_EDITORIAL_DRAFT"&&eligibleKnownQuestion(input.query,context)){
  if(!process.env.SYMPHONY_QUESTION_VECTOR_DIR)throw Error("question_index_not_configured");
  const ranked=searchKnownQuestionIndex(process.env.SYMPHONY_QUESTION_VECTOR_DIR,questionEmbedding,process.env.SYMPHONY_QUESTION_DELTA_DIR);
  const contrast=contrastQuestions(input.query,ranked.candidates);
  questionCandidates={...ranked,candidates:contrast.candidates,contrast:{mode:contrast.mode,cueIds:contrast.cueIds}};
 }
 const result=await scriptureSkill(input,rank);
 if(answer!==undefined){
  const statements=result.status==="EVIDENCE_FOUND"?validateSynthesis(answer,result.evidence):null;
  const valid=!!statements&&result.requiredGroups.every(g=>statements.some(s=>s.citations.some(c=>g.includes(c.evidenceId))));
  console.log(JSON.stringify({status:valid?"CITATIONS_VERIFIED":"CITATION_VALIDATION_FAILED",statements:valid?statements:[],theologicalReview:"NOT_PERFORMED"}));
  if(!valid)process.exitCode=2;
 }else console.log(JSON.stringify({...result,...(questionCandidates?{questionCandidates}: {})}));
}
main().catch(e=>{console.error(JSON.stringify({error:e instanceof Error?e.message:"skill_failed"}));process.exitCode=1;});
