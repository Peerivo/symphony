import {relatedQuestionHint} from "./known-question-lexical";
import {publicQuoteReferences} from "./public-quote-search";
import {focusedPublicIntent} from "./focused-public-search";
import type {SearchExpansion} from "./search-expansion";
import {synthesize,type AnswerModel} from "./answer";
import {verseLabel} from "./scripture-labels";
import {safeKnownAnswer} from "./known-question-verifier";
import {retrieveScripture} from "./concept-retrieval";
import {indexedEvidence,indexedVerse} from "./scripture-index";
import {patristicResearch,directFeofanEvidence,patristicDraftEvidence} from "./patristic-texts";
import {patristicCatalogueLinks} from "./patristic-catalogue";
import {parseReference,prepareSearchQuery} from "./search-query";
import {parseComparativeReference} from "./interreligious";
const context={purpose:"auto" as const,previousReferences:[]};
export function publicSearch(query:string,expansion?:SearchExpansion){
 const q=query.trim();
 if(!q||q.length>300||!prepareSearchQuery(q)||parseComparativeReference(q))return null;
 const known=safeKnownAnswer(q,context);
 const exact=parseReference(q);
 const focused=focusedPublicIntent(q);
 const quotes=exact?[]:publicQuoteReferences(q);
 const related=!exact&&!quotes.length&&!focused&&!expansion&&known?.status!=="KNOWN_EDITORIAL_DRAFT"?relatedQuestionHint(q):null;
 const ranked=exact?Array.from({length:Math.min(24,exact.endVerse-exact.verse+1)},(_,i)=>exact.book+"."+exact.chapter+"."+(exact.verse+i)).filter(r=>!!indexedVerse(r)):known?.status==="KNOWN_EDITORIAL_DRAFT"?[...new Set(known.references)]:focused?focused.references:quotes.length?quotes:expansion?.references.length?[...new Set(expansion.references)].filter(r=>!!indexedVerse(r)).slice(0,6):retrieveScripture(q,context,[],12,{searchExpansion:expansion}).references;
 const refs=(related?[...new Set([...related.references.slice(0,3),...ranked,...related.references])]:ranked).slice(0,12);
 const scripture=refs.flatMap(r=>{const e=indexedEvidence(r);return e?[{...e,label:verseLabel(r)}]:[]});
 const patristic=patristicResearch(q,refs,focused?2:4);
 const direct=patristic.directFeofan;
 const catalogue=patristicCatalogueLinks(refs,18).map(c=>({...c,label:verseLabel(c.reference)}));
 return {query:q,retrievalStatus:exact?"EXACT_REFERENCE" as const:known?.status==="KNOWN_EDITORIAL_DRAFT"||focused?.exact?"KNOWN_QUESTION" as const:quotes.length?"EXACT_QUOTE" as const:expansion?.references.length?"MODEL_CANDIDATES" as const:"CANDIDATES" as const,relatedQuestion:related?{id:related.id,question:related.question}:null,mode:exact?"REFERENCE" as const:"TOPIC" as const,scripture,directFeofan:direct.sections.map(c=>({...c,linkedLabels:[...new Set([...c.matchedReferences,...c.matchedReadings])].map(verseLabel)})),moreDirect:Math.max(0,direct.totalSections-direct.sections.length),patristicTexts:(focused?patristic.patristicTexts.filter(t=>t.relation==="CITES"):patristic.patristicTexts).map(c=>({...c,linkedLabels:[...new Set([...c.matchedReferences,...c.matchedReadings])].map(verseLabel)})),catalogue,focus:focused?{id:focused.id,facets:focused.facets,sources:focused.sources}:null,answer:known?.status==="KNOWN_EDITORIAL_DRAFT"?{question:known.question,text:known.response,status:"EDITORIAL_DRAFT" as const}:focused?.exact?{question:focused.question,text:focused.response,status:"EDITORIAL_DRAFT" as const}:null,choices:known?.status==="AMBIGUOUS"?known.choices:[],status:scripture.length||direct.sections.length||patristic.patristicTexts.length||catalogue.length?"FOUND" as const:"NO_MATCH" as const};
}

export type PublicResult=NonNullable<ReturnType<typeof publicSearch>>;
export async function compactPublicAnswer(result:PublicResult,model:AnswerModel){
 if(result.status!=="FOUND"||!result.scripture.length||result.answer)return null;
 const fathers=directFeofanEvidence(result.directFeofan).slice(0,2);
 const supplemental=fathers.length?[]:patristicDraftEvidence(result.patristicTexts.filter(t=>t.relation==="CITES")).slice(0,1);
 const sources=[...result.scripture.slice(0,4),...fathers,...supplemental];
 const answer=await synthesize(result.query,sources,model,[],18000,result.mode==="REFERENCE"?"exegesis":"practical");
 if(answer.status!=="DRAFT_AI")return {status:answer.status,statements:[]};
 if(answer.statements.length>3||answer.statements.reduce((n,s)=>n+s.text.length,0)>1000)return {status:"CITATION_VALIDATION_FAILED" as const,statements:[]};
 return {status:answer.status,statements:answer.statements.map(s=>({text:s.text,sources:[...new Set(s.citations.map(c=>c.evidenceId))].map(id=>{
  const e=sources.find(e=>e.id===id)!;
  return {id,label:e.osis?verseLabel(e.osis):e.attribution+" · "+e.locator,url:e.url};
 })}))};
}
