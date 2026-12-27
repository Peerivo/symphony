import reviewed from "../fixtures/apologetics/reviewed-question-drafts-v1.json";
import extension from "../fixtures/apologetics/practical-answers-extension-v1.json";
import corpus from "../fixtures/apologetics/disputed-passages-v1.json";
import practical from "../fixtures/apologetics/practical-answers-v1.json";
import aliases from "../fixtures/apologetics/question-aliases-v1.json";
import intents from "../fixtures/apologetics/semantic-intents-v1.json";
import {normalizeSearchText,parseReference} from "./search-query";
import {compileResearchContext,type ResearchContext} from "./research-context";
import {indexedEvidence} from "./scripture-index";
const normalize=(q:string)=>normalizeSearchText(q).replace(/\s+/g," ").trim();
const indexedCards=[...corpus.cases.map(c=>({id:c.id,question:c.question,aliases:aliases[c.id as keyof typeof aliases]??[],references:[...c.disputedReferences,...c.contextReferences],response:c.orthodoxResponse,source:{url:c.orthodoxSource,locator:c.orthodoxLocator}})),...practical.cases.map(c=>({...c,source:undefined}))];
const cards=[...indexedCards,...extension.cases.map(c=>({...c,source:c.source?{url:c.source.url,locator:c.source.locator}:undefined}))];
// Editorial imports are exact-match only. Preserve frozen vector catalogues and
// never treat the external question URL as evidence supporting our own answer.
const reviewedCards=reviewed.cases.filter(c=>c.reviewStatus==="DRAFT").map(c=>({...c,source:undefined}));
export function pendingQuestionFormulations(){return extension.cases.flatMap(c=>[c.question,...c.aliases].map(q=>[c.id,q] as [string,string]));}
export function expandedKnownQuestionCatalog(){return cards.map(c=>({id:c.id,question:c.question}));}
export function knownQuestionFormulations(){return indexedCards.flatMap(c=>[c.question,...c.aliases].map(q=>[c.id,q] as [string,string]));}
export function knownQuestionCatalog(){
 return indexedCards.map(c=>({id:c.id,question:c.question}));
}
export function knownAnswer(query:string,context:ResearchContext={purpose:"auto",previousReferences:[]},selectedId?:string){
 if(!query.trim()||query.length>300||parseReference(query)||context.purpose==="reference"||context.purpose==="comparison")return null;
 const plan=compileResearchContext(query,context);if(plan.scope!=="SCRIPTURE"||plan.usedHistory||plan.purpose==="comparison")return null;
 const q=normalize(query),tokens=q.split(" ");
 // A question with multiple explicit clauses or unrelated references needs fresh research.
 if((query.match(/\?/g)??[]).length>1)return null;
 const hits=[...cards,...reviewedCards].map(c=>{
  const exact=[c.question,...c.aliases].some(a=>normalize(a)===q);
  if(plan.explicitReferences.some(r=>!c.references.includes(r)))return {c,exact:false,satisfied:false};
  const groups=intents[c.id as keyof typeof intents]??[];
  const alternative=c.id==="AP03"?[["перв"],["сотвор","создан","творен"],["иисус","христ","сын"]]:[];
  const matches=(gs:readonly (readonly string[])[])=>gs.length>=2&&gs.every(g=>g.some(prefix=>tokens.some(t=>t.startsWith(prefix))));
  const satisfied=!c.id.startsWith("Q-")&&(matches(groups)||matches(alternative));
  return {c,exact,satisfied};
 }).filter(x=>x.exact||x.satisfied);
 const exact=hits.filter(x=>x.exact),matches=exact.length?exact:hits;
 // A model may suggest a catalogue ID; never silently override a conflicting exact match.
 // The selected card is still an unapproved draft, and the original question stays visible.
 if(selectedId!==undefined){
  const c=cards.find(x=>x.id===selectedId);
  if(!c||plan.explicitReferences.some(r=>!c.references.includes(r))||(matches.length>0&&!matches.some(x=>x.c.id===selectedId)))return null;
  const evidence=[...new Set(c.references)].map(indexedEvidence);
  if(evidence.some(e=>!e))return null;
  return {status:"KNOWN_EDITORIAL_DRAFT" as const,id:c.id,question:c.question,response:c.response,source:c.source,references:[...new Set(c.references)],evidence:evidence.flatMap(e=>e?[e]:[]),match:"MODEL_HYPOTHESIS" as const};
 }
 if(matches.length!==1)return matches.length?{status:"AMBIGUOUS" as const,choices:matches.map(x=>({id:x.c.id,question:x.c.question}))}:null;
 const {c}=matches[0];
 const evidence=[...new Set(c.references)].map(indexedEvidence);
 if(evidence.some(e=>!e))return null;
 return {status:"KNOWN_EDITORIAL_DRAFT" as const,id:c.id,question:c.question,response:c.response,source:c.source,references:[...new Set(c.references)],evidence:evidence.flatMap(e=>e?[e]:[]),match:exact.length?"EXACT" as const:"SEMANTIC_RULE" as const};
}

/** Public navigation only. No draft text or external source is returned by id. */
export function editorialSuggestion(id:string){
 const row=[...cards,...reviewedCards].find(c=>c.id===id);
 return row?{id:row.id,question:row.question,references:row.references.filter(r=>indexedEvidence(r))}:null;
}
