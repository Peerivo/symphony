import {patristicSection,patristicResearch,patristicDraftEvidence,directFeofanEvidence} from "../lib/patristic-texts";
import {scriptureSkill} from "../lib/scripture-skill";
import {selectModelEvidence,validateSynthesis} from "../lib/answer";
async function main(){
 const args=process.argv.slice(2);
 if(args[0]==="--section"){
  const s=patristicSection(args[1]??"");if(!s)throw Error("section_not_found");
  console.log(JSON.stringify(s,null,2));return;
 }
 if(args.length)throw Error("usage: JSON {query,answer?} on stdin or --section ID");
 const chunks:Buffer[]=[];let size=0;
 for await(const chunk of process.stdin){const b=Buffer.from(chunk);size+=b.length;if(size>65536)throw Error("input_too_large");chunks.push(b)}
 const raw=JSON.parse(Buffer.concat(chunks).toString("utf8"));
 if(!raw||typeof raw!=="object"||Array.isArray(raw)||Object.keys(raw).some(k=>!["query","answer"].includes(k))||typeof raw.query!=="string"||!raw.query.trim()||raw.query.length>300)throw Error("invalid_input");
 const scripture=await scriptureSkill({query:raw.query});
 const {directFeofan,patristicTexts:texts}=patristicResearch(raw.query,scripture.references,4);
 const patristic=[...directFeofanEvidence(directFeofan.sections),...patristicDraftEvidence(texts)];
 const groups=patristic.length?[patristic.map(e=>e.id)]:[];
 const all=[...scripture.evidence,...patristic];
 const {selected,input}=selectModelEvidence(raw.query,all,groups,16000,"exegesis");
 if(raw.answer!==undefined){
  const statements=patristic.length?validateSynthesis(raw.answer,selected):null;
  const valid=!!statements&&groups.every(g=>statements.some(s=>s.citations.some(c=>g.includes(c.evidenceId))));
  console.log(JSON.stringify({status:valid?"CITATIONS_VERIFIED":"CITATION_VALIDATION_FAILED",statements:valid?statements:[],theologicalReview:"NOT_PERFORMED"}));
  if(!valid)process.exitCode=2;
 }else console.log(JSON.stringify({status:patristic.length?"PATRISTIC_DRAFT_CANDIDATES":"NO_PATRISTIC_TEXT",theologicalReview:"NOT_PERFORMED",directFeofan,texts,evidence:selected,modelInput:input,requiredGroups:groups},null,2));
}
main().catch(e=>{console.error(JSON.stringify({error:e instanceof Error?e.message:"research_failed"}));process.exitCode=1});
