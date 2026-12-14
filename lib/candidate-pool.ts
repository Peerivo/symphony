import {retrieveScripture,findQuoteCandidate} from "./concept-retrieval";
import {searchIndex,searchSparseVectors,searchRareTerms,indexedVerse} from "./scripture-index";
import {searchPassages} from "./passage-search";
import {prepareSearchQuery,parseReference} from "./search-query";
export type Retrieval=ReturnType<typeof retrieveScripture>;
export type Candidate={osis:string;routes:string[];score:number};
export function candidatePool(query:string,base:Retrieval=retrieveScripture(query),limit=100){
 const cap=Math.min(150,Math.max(1,Math.floor(limit)));
 if(base.plan.scope!=="SCRIPTURE"||base.plan.usedHistory||base.plan.explicitReferences.length||parseReference(query)||!prepareSearchQuery(query)||findQuoteCandidate(query,searchIndex(query).map(v=>v.osis)))
  return {protected:true,candidates:base.references.map(osis=>({osis,routes:["EXACT"],score:1}))};
 const votes=new Map<string,Map<string,number>>();
 const add=(name:string,refs:readonly string[],weight=1)=>{
  for(const [i,osis] of [...new Set(refs)].entries()){
   if(!indexedVerse(osis))continue;
   const byRoute=votes.get(osis)??new Map<string,number>();
   byRoute.set(name,Math.max(byRoute.get(name)??0,weight/(12+i)));votes.set(osis,byRoute);
  }
 };
 add("primary",base.references);
 add("lexical",searchIndex(query,24).map(v=>v.osis));add("lexical",searchSparseVectors(query,24).map(v=>v.osis));
 add("rare",searchRareTerms(query,100).map(v=>v.osis),.9);
 add("passage",searchPassages(query,24));
 add("concept",base.matches.flatMap(m=>m.refs));
 add("modelAddress",base.retrievalPlan.suggestedReferences,1.5);
 for(const q of base.retrievalPlan.suggestedQueries)add("modelQuery",searchRareTerms(q,30).map(v=>v.osis));
 const rank=[...votes].map(([osis,r])=>({osis,routes:[...r.keys()],score:[...r.values()].reduce((a,b)=>a+b,0)})).sort((a,b)=>b.score-a.score||a.osis.localeCompare(b.osis));
 // Make the recall pool a union, not the intersection; deterministic order.
 const direct=rank.filter(x=>x.routes.includes("modelAddress"));
 return {protected:false,candidates:[...direct,...rank.filter(x=>!x.routes.includes("modelAddress"))].slice(0,cap)};
}
