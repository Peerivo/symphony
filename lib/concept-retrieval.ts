import {expansionCandidates,reformulateQuestion,diversifyCandidates,retainAddressHints,type SearchExpansion} from "./search-expansion";
import {verifiedSemanticRanks} from "./semantic-rank";
import {normalizeSearchText,prepareSearchQuery,parseReference} from "./search-query";
import {stem} from "./scripture-lexicon";
import {concepts} from "./scripture-concepts";
import {compileResearchContext,fuseReferences,type ResearchContext} from "./research-context";
import {indexedVerse,searchIndex,searchSparseVectors} from "./scripture-index";
export type ConceptMatch={id:string;label:string;phrase:string;score:number;refs:string[]};
const tokens=(s:string)=>normalizeSearchText(s).split(" ").filter(Boolean);
const conceptStem=(w:string)=>{
 const v=w.replace(/(?:ый|ий|ая|яя|ое|ее|ые|ие|ого|его|ому|ему|ыми|ими|ую|юю|ой|ей)$/u,"");
 return v.length>=4&&v!==w?v:stem(w);
};
const similar=(a:string,b:string)=>a===b||conceptStem(a)===conceptStem(b)||(a.length>=6&&b.length>=6&&a.slice(0,5)===b.slice(0,5));
const prepared=concepts.map(c=>({concept:c,phrases:c.phrases.map(phrase=>({phrase,words:tokens(phrase)}))}));
const byId=new Map(concepts.map(c=>[c.id,c]));
/** Phrase/window matching: semantic navigation hypotheses only, no user profiling. */
export function matchConcepts(query:string):ConceptMatch[]{
 if(!prepareSearchQuery(query))return [];
 const words=tokens(query),whole=" "+words.join(" ")+" ";
 const found:ConceptMatch[]=[];
 for(const {concept:c,phrases} of prepared){
  let best:{phrase:string;score:number}|undefined;
  for(const {phrase,words:target} of phrases){
   let score=0;
   if(whole.includes(" "+target.join(" ")+" "))score=8+target.length;
   else if(target.length===1){if(words.some(w=>similar(w,target[0])))score=5;}
   else{
    // Match each target token once within a bounded local window, not across unrelated sentences.
    for(let i=0;i<words.length;i++){
     if(!target.some(t=>similar(words[i],t)))continue;
     const window=words.slice(i,i+Math.min(10,target.length+4)),used=new Set<number>();
     if(target.every(t=>{const j=window.findIndex((w,k)=>!used.has(k)&&similar(w,t));if(j<0)return false;used.add(j);return true;})){score=6+target.length;break}
    }
   }
   if(score&&(!best||score>best.score))best={phrase,score};
  }
  if(best)found.push({id:c.id,label:c.label,phrase:best.phrase,score:best.score,refs:[...c.refs]});
 }
 return found.sort((a,b)=>b.score-a.score).slice(0,3);
}
export function conceptReferences(matches:readonly ConceptMatch[]){
 const primary=[...new Set(matches.flatMap(m=>m.refs))];
 const adjacent=[...new Set(matches.flatMap(m=>(byId.get(m.id)?.related??[]).flatMap(id=>byId.get(id)?.refs.slice(0,1)??[])))].filter(r=>!primary.includes(r));
 return {primary,adjacent};
}
/** Prefer a contiguous remembered quotation to a thematic association. */
export function findQuoteCandidate(query:string,index:readonly string[]){
 const q=tokens(query).map(stem);
 if(q.length<2||q.length>16||q.filter(w=>w.length>=4).length<2||/[?]/u.test(query))return null;
 const needle=" "+q.join(" ")+" ";
 for(const id of index.slice(0,5)){
  const verse=indexedVerse(id);
  if(verse&&(" "+tokens(verse.text).map(stem).join(" ")+" ").includes(needle))return id;
 }
 return null;
}
export function rankCandidates(plan:ReturnType<typeof compileResearchContext>,lexical:readonly string[],index:readonly string[],matches:readonly ConceptMatch[],limit=12,quote:string|null=null,semantic:unknown=undefined,sparse:readonly string[]=[],expanded:readonly string[]=[]){
 if(plan.scope==="COMPARATIVE_REFERENCE")return [];
 if(plan.explicitReferences.length)return plan.explicitReferences.slice(0,limit);
 if(plan.usedHistory)return plan.references.slice(0,limit);
 const {primary,adjacent}=conceptReferences(matches);
 const preferred=quote?[quote]:plan.topics.length?[plan.references[0]]:matches.length?[primary[0]]:[];
 const neural=semantic===undefined?[]:verifiedSemanticRanks(semantic)??[];
 const ranked=fuseReferences([plan.references,lexical,index,primary,neural,sparse,expanded],limit);
 // Strong curated semantic signals should not be buried by correlated BM25/sparse lists.
 // Keep a small diversified early window; exact addresses and remembered quotes still win.
 const strong=matches.filter(m=>m.score>=7);
 const anchors=quote?[]:strong.length?[...new Set(strong.flatMap(m=>m.refs.slice(0,2)))].slice(0,4):[];

 return [...new Set([...preferred,...anchors,...ranked,...adjacent])].filter(Boolean).slice(0,limit);
}
type RetrievalOptions={useIndex?:boolean;semantic?:unknown;searchExpansion?:SearchExpansion};
export function retrieveScripture(query:string,context:ResearchContext={purpose:"auto",previousReferences:[]},lexical:readonly string[]=[],limit=12,options:RetrievalOptions={}){
 const plan=compileResearchContext(query,context),useIndex=options.useIndex!==false;
 const canExpand=plan.scope==="SCRIPTURE"&&!plan.usedHistory&&!plan.explicitReferences.length;
 const automatic=canExpand&&useIndex?reformulateQuestion(query):[];
 const hints=canExpand&&useIndex?options.searchExpansion??{queries:[],references:[]}: {queries:[],references:[]};
 const matches=canExpand?matchConcepts(query):[];
 const index=useIndex&&plan.scope==="SCRIPTURE"&&!plan.usedHistory?searchIndex(query).map(v=>v.osis):[];
 let sparse:string[]=[];
 if(useIndex&&canExpand)try{sparse=searchSparseVectors(query).map(v=>v.osis)}catch{/* BM25 remains available. */}
 const expanded=useIndex?expansionCandidates([...automatic,...hints.queries],hints.references):[];
 const quote=useIndex?(findQuoteCandidate(query,index)??automatic.map(q=>findQuoteCandidate(q,searchIndex(q).map(v=>v.osis))).find(Boolean)??null):null;
 const ranked=useIndex&&parseReference(query)?index.slice(0,limit):rankCandidates(plan,lexical,index,matches,limit,quote,options.semantic,sparse,expanded);
 const references=canExpand&&!quote&&(hints.queries.length||hints.references.length)?retainAddressHints(diversifyCandidates(ranked,expansionCandidates(hints.queries,hints.references),limit),hints.references,limit):ranked;
 return {plan,matches,references,verses:useIndex?references.flatMap(r=>{const v=indexedVerse(r);return v?[v]:[]}):[],retrievalPlan:{automaticQueries:automatic,suggestedQueries:hints.queries,suggestedReferences:hints.references,expandedCandidates:expanded}};
}
