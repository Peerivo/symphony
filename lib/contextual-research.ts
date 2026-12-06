import {expansionCandidates,reformulateQuestion} from "./search-expansion";
import {findQuoteCandidate,matchConcepts,rankCandidates} from "./concept-retrieval";
import {indexedEvidence,searchIndex,searchSparseVectors} from "./scripture-index";
import {research,buildEvidence,type Evidence} from "./research";
import {searchCorpus} from "./search";
import {compileResearchContext,type ResearchContext} from "./research-context";
import {withAzbyka,type ResearchDepth} from "./federated-research";
import type {AzbykaProvider} from "./azbyka-provider";
export async function contextualResearch(query:string,context:ResearchContext,depth:ResearchDepth,provider:AzbykaProvider,local:typeof searchCorpus=searchCorpus,useIndex=local===searchCorpus){
 const plan=compileResearchContext(query,context);
 const base=await research(query,local)??(plan.usedHistory?await research(plan.references[0],local):null);
 if(!base)return null;
 if(plan.scope==="COMPARATIVE_REFERENCE")return {...await withAzbyka(base,query,depth,async()=>null),indexStatus:"NOT_REQUESTED" as const,context:{...plan,concepts:[],references:[],needsClarification:false}};
 const lexical=base.evidence.flatMap(e=>e.osis?[e.osis]:[]);
 let indexStatus:"AVAILABLE"|"UNAVAILABLE"|"NOT_REQUESTED"="NOT_REQUESTED", indexRefs:string[]=[];
 if(useIndex){
  try{indexRefs=plan.usedHistory?[]:searchIndex(query).map(v=>v.osis);indexStatus="AVAILABLE"}
  catch{indexStatus="UNAVAILABLE"}
 }
 const concepts=plan.explicitReferences.length||plan.usedHistory?[]:matchConcepts(query);
 let sparse:string[]=[];
 if(useIndex&&indexStatus==="AVAILABLE"&&!plan.usedHistory&&!plan.explicitReferences.length)try{sparse=searchSparseVectors(query).map(v=>v.osis)}catch{/* Lexical ranking remains available. */}
 const reformulated=plan.usedHistory||plan.explicitReferences.length?[]:reformulateQuestion(query);
 const expanded=useIndex&&indexStatus==="AVAILABLE"?expansionCandidates(reformulated):[];
 const quote=findQuoteCandidate(query,indexRefs)??(useIndex&&indexStatus==="AVAILABLE"?reformulated.map(q=>findQuoteCandidate(q,searchIndex(q).map(v=>v.osis))).find(Boolean):null)??null;
 const ranked=rankCandidates(plan,lexical,indexRefs,concepts,12,quote,undefined,sparse,expanded);
 const evidence:Evidence[]=[];
 let remaining=16000;
 const add=(e:Evidence)=>{
  if(evidence.length>=24||e.text.length>remaining||evidence.some(x=>x.id===e.id))return;
  if(e.supportingFragmentId&&!evidence.some(x=>x.id===e.supportingFragmentId))return;
  evidence.push(e);remaining-=e.text.length;
 };
 // Give selected verse addresses room before broad graph hits occupy the evidence budget.
 for(const ref of ranked)for(const e of base.evidence.filter(e=>e.osis===ref))add(e);
 const additional=ranked.filter(ref=>!evidence.some(e=>e.osis===ref)).slice(0,depth==="compact"?2:depth==="standard"?4:6);
 const deadline=Date.now()+7000;
 for(const ref of additional){
  if(Date.now()>deadline||evidence.length>=24||remaining<=0)break;
  try{
   const r=await local(ref);
   for(const e of buildEvidence({...r,verses:r.verses.filter(v=>v.osis===ref),claims:[],fragments:[],questions:[]})){
    add(e);
   }
  }catch{/* An unavailable local source never invents text. */}
  if(useIndex&&indexStatus==="AVAILABLE"&&!evidence.some(e=>e.osis===ref)){
   try{const e=indexedEvidence(ref);if(e)add(e);}
   catch{indexStatus="UNAVAILABLE"}
  }
 }
 for(const e of base.evidence)if(!plan.explicitReferences.length||!e.osis||ranked.includes(e.osis))add(e);
 const rank=new Map(ranked.map((r,i)=>[r,i]));
 evidence.sort((a,b)=>(rank.get(a.osis??"")??100)-(rank.get(b.osis??"")??100));
 const pack=await withAzbyka({...base,evidence,indexStatus},query,depth,provider,ranked);
 return {...pack,context:{...plan,concepts:concepts.map(({id,label,phrase})=>({id,label,phrase})),references:ranked,needsClarification:!ranked.length&&!evidence.length}};
}
