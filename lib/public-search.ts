import {externalCommentaryForVerse} from "./external-commentary";
import {relatedQuestionHint} from "./known-question-lexical";
import {publicQuoteReferences} from "./public-quote-search";
import {focusedPublicIntent} from "./focused-public-search";
import {type PlannerModel} from "./semantic-planner";
import {explicitReferences} from "./research-context";
import type {SearchExpansion} from "./search-expansion";
import {synthesize,type AnswerModel} from "./answer";
import {verseLabel} from "./scripture-labels";
import {safeKnownAnswer} from "./known-question-verifier";
import {retrieveScripture} from "./concept-retrieval";
import {indexedEvidence,indexedVerse,searchIndex} from "./scripture-index";
import {patristicSection,patristicResearch,directFeofanReadings,directFeofanEvidence,patristicDraftEvidence,searchPatristicSummaries} from "./patristic-texts";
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
 return assemblePublicResult(q,refs,{exact:!!exact,known,focused,related,quotes,summaryQueries:exact||quotes.length?[]:[q],modelSelected:!!expansion?.references.length});
}
type AssemblyOptions={exact?:boolean;known?:ReturnType<typeof safeKnownAnswer>;focused?:ReturnType<typeof focusedPublicIntent>;related?:ReturnType<typeof relatedQuestionHint>;quotes?:string[];modelSelected?:boolean;addressOnly?:boolean;semanticSections?:readonly string[];summaryQueries?:readonly string[]};
export function assemblePublicResult(q:string,refs:string[],options:AssemblyOptions={}){
 const {exact,known,focused,related,quotes=[],modelSelected,addressOnly,summaryQueries=[]}=options;
 const scripture=refs.flatMap(r=>{const e=indexedEvidence(r);return e?[{...e,label:verseLabel(r),verseUrl:externalCommentaryForVerse(r)?.url??e.url}]:[]});
 const patristic=addressOnly?{directFeofan:directFeofanReadings(refs,3),patristicTexts:[]}:patristicResearch(q,refs,focused?2:4);
 const direct=patristic.directFeofan;
 const summaryCandidates=!exact&&refs.length?searchPatristicSummaries(summaryQueries,[...direct.sections.map(c=>c.id),...patristic.patristicTexts.map(c=>c.parent)]):[];
 const seen=new Set([...direct.sections.map(s=>s.id),...patristic.patristicTexts.map(s=>s.parent),...summaryCandidates.map(s=>s.id)]);
 const vectorReadings=(options.semanticSections??[]).flatMap(id=>{
  if(seen.has(id))return [];
  seen.add(id);
  const s=patristicSection(id);
  return s?[{id:s.id,author:s.author,work:s.work,locator:s.locator,url:s.url,text:s.text,linkedLabels:[] as string[],relation:"SEMANTIC_CANDIDATE" as const}]:[];
 }).slice(0,2);
 const catalogue=patristicCatalogueLinks(refs,18).map(c=>({...c,label:verseLabel(c.reference)}));
 return {query:q,semantic:null as null|"ARCHIVE"|"VECTOR",vectorReadings,retrievalStatus:exact?"EXACT_REFERENCE" as const:known?.status==="KNOWN_EDITORIAL_DRAFT"||focused?.exact?"KNOWN_QUESTION" as const:quotes.length?"EXACT_QUOTE" as const:modelSelected?"MODEL_CANDIDATES" as const:"CANDIDATES" as const,relatedQuestion:related?{id:related.id,question:related.question}:null,mode:exact?"REFERENCE" as const:"TOPIC" as const,scripture,directFeofan:direct.sections.map(c=>({...c,linkedLabels:[...new Set([...c.matchedReferences,...c.matchedReadings])].map(verseLabel)})),moreDirect:Math.max(0,direct.totalSections-direct.sections.length),patristicTexts:(focused?patristic.patristicTexts.filter(t=>t.relation==="CITES"):patristic.patristicTexts).map(c=>({...c,linkedLabels:[...new Set([...c.matchedReferences,...c.matchedReadings])].map(verseLabel)})),catalogue,summaryCandidates,focus:focused?{id:focused.id,facets:focused.facets,sources:focused.sources}:null,answer:known?.status==="KNOWN_EDITORIAL_DRAFT"?{question:known.question,text:known.response,status:"EDITORIAL_DRAFT" as const}:focused?.exact?{question:focused.question,text:focused.response,status:"EDITORIAL_DRAFT" as const}:null,choices:known?.status==="AMBIGUOUS"?known.choices:[],status:scripture.length||direct.sections.length||patristic.patristicTexts.length||catalogue.length?"FOUND" as const:"NO_MATCH" as const};
}

/** Model proposes addresses; only exact corpus lookup and direct commentary links follow.
 * Empty model result is an abstention, never a request to pad with lexical matches. */
export function publicSearchByModelAddresses(query:string,references:readonly string[],summaryQueries:readonly string[]=[]){
 const q=query.trim();
 if(!q||q.length>300||!prepareSearchQuery(q)||parseComparativeReference(q))return null;
 const exact=parseReference(q);
 if(exact)return publicSearch(q);
 const refs=[...new Set(references)].filter(r=>!!indexedVerse(r)).slice(0,16);
 return assemblePublicResult(q,refs,{modelSelected:true,addressOnly:true,summaryQueries});
}

export type PublicResult=NonNullable<ReturnType<typeof publicSearch>>;
export async function compactPublicAnswer(result:PublicResult,model:AnswerModel){
 if(result.status!=="FOUND"||!result.scripture.length||result.answer)return null;
 const fathers=directFeofanEvidence(result.directFeofan).slice(0,2).map(e=>({...e,relation:result.directFeofan.find(c=>e.id==="patristic:"+c.id+":full")?.relation}));
 const supplemental=fathers.length?[]:patristicDraftEvidence(result.patristicTexts.filter(t=>t.relation==="CITES")).slice(0,1).map(e=>({...e,relation:"CITES" as const}));
 const sources=[...result.scripture.slice(0,result.retrievalStatus==="MODEL_CANDIDATES"?16:4),...fathers,...supplemental];
 let abstained=false;
 const answer=await synthesize(result.query,sources,async input=>{
  const raw=await model(input);
  if(raw&&typeof raw==="object"&&!Array.isArray(raw)&&Object.keys(raw).join(",")==="statements"&&Array.isArray((raw as {statements:unknown}).statements)&&!(raw as {statements:unknown[]}).statements.length)abstained=true;
  return raw;
 },[result.scripture.map(e=>e.id)],30000,result.mode==="REFERENCE"?"exegesis":"practical");
 if(abstained)return {status:"INSUFFICIENT_EVIDENCE" as const,statements:[]};
 if(answer.status!=="DRAFT_AI")return {status:answer.status,statements:[]};
 if(answer.statements.length>3||answer.statements.reduce((n,s)=>n+s.text.length,0)>1000)return {status:"CITATION_VALIDATION_FAILED" as const,statements:[]};
 return {status:answer.status,statements:answer.statements.map(s=>({text:s.text,sources:[...new Set(s.citations.map(c=>c.evidenceId))].map(id=>{
  const e=sources.find(e=>e.id===id)!;
  return {id,quote:s.citations.find(c=>c.evidenceId===id)!.quote,label:e.osis?verseLabel(e.osis):e.attribution+" · "+e.locator,url:e.osis?externalCommentaryForVerse(e.osis)?.url??e.url:e.url};
 })}))};
}

/** Model-generated reformulations, addresses and ranges; no search using the original question. */
export function readPublicModelPlan(raw:unknown){
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
 const x=raw as Record<string,unknown>;
 if(Object.keys(x).sort().join(",")!=="queries,references,themes")return null;
 const strings=(v:unknown,n:number,max:number):v is string[]=>Array.isArray(v)&&v.length<=n&&v.every(t=>typeof t==="string"&&t.trim().length>0&&t.length<=max);
 if(!strings(x.queries,6,120)||!strings(x.references,12,100)||!strings(x.themes,6,160))return null;
 const refs=x.references.flatMap(address=>{
  const r=parseReference(address);
  if(!r)return [];
  const all=Array.from({length:Math.min(16,r.endVerse-r.verse+1)},(_,i)=>r.book+"."+r.chapter+"."+(r.verse+i));
  return all.every(v=>!!indexedVerse(v))?all:[];
 });
 const viaQueries=x.queries.flatMap(q=>prepareSearchQuery(q)?searchIndex(q,2).map(v=>v.osis):[]);
 return {references:[...new Set([...refs,...viaQueries])].slice(0,16),themes:x.themes};
}
export async function modelFirstPublicSearch(query:string,planner:PlannerModel,model:AnswerModel){
 const q=query.trim();
 if(!q||q.length>300||!prepareSearchQuery(q)||parseComparativeReference(q))return null;
 if(parseReference(q)){
  const result=publicSearch(q)!;
  const aiAnswer=await compactPublicAnswer(result,model);
  return {...result,aiAnswer,aiStatus:aiAnswer?.status??"INSUFFICIENT_EVIDENCE"};
 }
 let references:string[]=[];
 let planned=false;
 try{
  const selected=readPublicModelPlan(await planner({question:q,purpose:"auto",themes:[]}));
  if(selected){
   references=[...new Set([...explicitReferences(q),...selected.references])].filter(r=>!!indexedVerse(r)).slice(0,16);
   planned=true;
  }
 }catch{/* No keyword fallback on a failed model call. */}
 const result=publicSearchByModelAddresses(q,references)!;
 if(!planned||!references.length)return {...result,aiAnswer:null,aiStatus:planned?"INSUFFICIENT_EVIDENCE":"PLANNER_UNAVAILABLE"};
 const aiAnswer=await compactPublicAnswer(result,model);
 if(aiAnswer?.status==="DRAFT_AI"){
  const used=new Set(aiAnswer.statements.flatMap(s=>s.sources.map(c=>c.id)));
  const scripture=result.scripture.filter(e=>used.has(e.id));
  const directFeofan=result.directFeofan.filter(c=>used.has("patristic:"+c.id+":full"));
  const catalogue=patristicCatalogueLinks(scripture.map(e=>e.osis!),18).map(c=>({...c,label:verseLabel(c.reference)}));
  return {...result,scripture,directFeofan,moreDirect:0,patristicTexts:[],catalogue,aiAnswer,aiStatus:aiAnswer.status};
 }
 return {...result,aiAnswer,aiStatus:aiAnswer?.status??"INSUFFICIENT_EVIDENCE"};
}
