import {knownQuestionFormulations,pendingQuestionFormulations,knownAnswer,expandedKnownQuestionCatalog} from "./known-answers";
import {prepareSearchQuery,parseReference} from "./search-query";
import {eligibleKnownQuestion} from "./known-question-verifier";
import {stem} from "./scripture-lexicon";
const context={purpose:"auto" as const,previousReferences:[]};
// Generic question wrappers are not theological evidence.
const wrappers=new Set("почему нужно надо можно должен должна делать стать значит означает понять относиться поступать избавиться перестать научиться справиться человек люди бог христос христианин библия писание слово вера вере верой".split(" "));
function terms(text:string){
 return [...new Set((prepareSearchQuery(text)?.terms??[]).filter(t=>t.length>=4&&!wrappers.has(t)).map(stem))];
}
const rows=[...knownQuestionFormulations(),...pendingQuestionFormulations()].map(([id,q])=>({id,q,terms:terms(q)}));
const similar=(a:string,b:string)=>a===b||a.length>=5&&b.length>=5&&a.slice(0,5)===b.slice(0,5);
const weight=(t:string)=>Math.log(1+rows.length/(1+rows.filter(r=>r.terms.some(x=>similar(t,x))).length));
const weights=new Map(rows.flatMap(r=>r.terms).map(t=>[t,weight(t)]));
export function lexicalQuestionCandidates(query:string){
 if(parseReference(query)||!eligibleKnownQuestion(query,context))return [];
 const q=terms(query);
 if(q.length<2)return [];
 const best=new Map<string,{id:string;question:string;score:number;matches:number}>();
 for(const row of rows){
  const used=new Set<number>();let n=0,overlap=0;
  for(const t of q){const i=row.terms.findIndex((x,k)=>!used.has(k)&&similar(t,x));if(i<0)continue;used.add(i);n++;overlap+=weights.get(row.terms[i])??1}
  if(n<2)continue;
  const total=row.terms.reduce((s,t)=>s+(weights.get(t)??1),0);
  const score=overlap/Math.max(1,total)*Math.min(1,n/Math.sqrt(q.length*row.terms.length));
  if(score<.35)continue;
  const previous=best.get(row.id);
  if(!previous||score>previous.score)best.set(row.id,{id:row.id,question:row.q,score,matches:n});
 }
 return [...best.values()].sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id)).slice(0,3);
}

/** A related saved question supplies navigation hypotheses only, never its response. */
export function relatedQuestionHint(query:string){
 const candidates=lexicalQuestionCandidates(query);
 if(candidates.length!==1)return null;
 const c=candidates[0],local=knownAnswer(query,context);
 if(c.score<.5&&!(local?.status==="KNOWN_EDITORIAL_DRAFT"&&local.id===c.id))return null;
 const selected=knownAnswer(query,context,c.id);
 if(selected?.status!=="KNOWN_EDITORIAL_DRAFT")return null;
 const question=expandedKnownQuestionCatalog().find(x=>x.id===c.id)?.question;
 return question?{id:c.id,question,references:selected.references}:null;
}
