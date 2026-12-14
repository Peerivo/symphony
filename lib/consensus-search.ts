import {retainAddressHints} from "./search-expansion";
import {findQuoteCandidate,retrieveScripture} from "./concept-retrieval";
import {searchIndex,searchSparseVectors,indexedVerse} from "./scripture-index";
import {searchPassages} from "./passage-search";
import {prepareSearchQuery,parseReference,normalizeSearchText} from "./search-query";
import {stem} from "./scripture-lexicon";
import {concepts} from "./scripture-concepts";
type Vote={family:string;refs:string[]};
export function consensusRank(votes:readonly Vote[],limit=12){
 const scores=new Map<string,Map<string,number>>();
 for(const {family,refs} of votes)for(const [i,r] of [...new Set(refs)].entries()){
  if(!indexedVerse(r))continue;
  const v=scores.get(r)??new Map<string,number>();v.set(family,Math.max(v.get(family)??0,1/(8+i)));scores.set(r,v);
 }
 return [...scores].map(([osis,v])=>({osis,families:[...v.keys()],score:[...v.values()].reduce((a,b)=>a+b,0)*(1+.15*(v.size-1))})).sort((a,b)=>b.score-a.score||a.osis.localeCompare(b.osis)).slice(0,limit);
}
export function consensusSearch(query:string,rounds=4,base=retrieveScripture(query)){
 if(base.plan.scope!=="SCRIPTURE"||base.plan.usedHistory||base.plan.explicitReferences.length||parseReference(query)||!prepareSearchQuery(query)||findQuoteCandidate(query,searchIndex(query).map(v=>v.osis)))return {references:base.references,rounds:0,trace:[]};
 const votes:Vote[]=[{family:"primary",refs:base.references},{family:"lexical",refs:searchIndex(query,24).map(v=>v.osis)},{family:"lexical",refs:searchSparseVectors(query,24).map(v=>v.osis)},{family:"passage",refs:searchPassages(query,24)},{family:"concept",refs:base.matches.flatMap(m=>m.refs)},{family:"model-address",refs:base.retrievalPlan.suggestedReferences}];
 const trace=[];const visited=new Set<string>();
 const qTerms=new Set(prepareSearchQuery(query)!.terms.map(stem));
 for(let step=0;step<Math.min(6,Math.max(0,rounds));step++){
  const roots=consensusRank(votes,24).filter(r=>!visited.has(r.osis)).slice(0,3);
  if(!roots.length)break;
  const links:string[]=[],feedback:string[]=[];
  for(const root of roots){
   visited.add(root.osis);
   for(const c of concepts.filter(c=>c.refs.includes(root.osis)))links.push(...c.refs,...c.related.flatMap(id=>concepts.find(x=>x.id===id)?.refs??[]));
   const words=normalizeSearchText(indexedVerse(root.osis)!.text).split(" ").filter(t=>t.length>=5);
   const overlapping=words.filter(t=>qTerms.has(stem(t)));
   if(overlapping.length)feedback.push(...searchIndex([...new Set([...prepareSearchQuery(query)!.terms,...overlapping])].slice(0,10).join(" "),12).map(v=>v.osis));
  }
  votes.push({family:"graph",refs:[...new Set(links)]},{family:"feedback",refs:[...new Set(feedback)]});
  trace.push({round:step+1,roots:roots.map(r=>r.osis),links:[...new Set(links)],feedback:[...new Set(feedback)]});
 }
 const rank=consensusRank(votes,12);
 return {references:retainAddressHints(rank.map(r=>r.osis),base.retrievalPlan.suggestedReferences,12),rounds:trace.length,trace,consensus:rank};
}
