import {validateSynthesis} from "../lib/answer";
import {readSkillInput,scriptureSkill} from "../lib/scripture-skill";
import {searchDenseIndex} from "../lib/dense-scripture-index";
async function main(){
 let size=0;const chunks:Buffer[]=[];
 for await(const chunk of process.stdin){const b=Buffer.from(chunk);size+=b.length;if(size>32768)throw Error("input_too_large");chunks.push(b)}
 const raw=JSON.parse(Buffer.concat(chunks).toString("utf8"));
 if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("invalid_input");
 const {queryEmbedding,answer,...rest}=raw,input=readSkillInput(rest);
 if(!input)throw Error("invalid_input");
 let rank:unknown;
 if(queryEmbedding!==undefined){
  if(!process.env.SYMPHONY_VECTOR_DIR)throw Error("dense_index_not_configured");
  rank=searchDenseIndex(process.env.SYMPHONY_VECTOR_DIR,queryEmbedding);
 }
 const result=await scriptureSkill(input,rank);
 if(answer!==undefined){
  const statements=result.status==="EVIDENCE_FOUND"?validateSynthesis(answer,result.evidence):null;
  const valid=!!statements&&result.requiredGroups.every(g=>statements.some(s=>s.citations.some(c=>g.includes(c.evidenceId))));
  console.log(JSON.stringify({status:valid?"CITATIONS_VERIFIED":"CITATION_VALIDATION_FAILED",statements:valid?statements:[],theologicalReview:"NOT_PERFORMED"}));
  if(!valid)process.exitCode=2;
 }else console.log(JSON.stringify(result));
}
main().catch(e=>{console.error(JSON.stringify({error:e instanceof Error?e.message:"skill_failed"}));process.exitCode=1;});
