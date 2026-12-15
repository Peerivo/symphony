import {searchPatristicTexts} from "./patristic-texts";
import {patristicCatalogueLinks} from "./patristic-catalogue";
import {azbykaDiscoveryLinks,azbykaSiteSearch} from "./azbyka-discovery";
import {consensusSearch} from "./consensus-search";
import type {ResearchOptions} from "./research-options";
import {expandResearch} from "./recursive-research";
import {recursiveResolver} from "./recursive-knowledge";
import {retrieveScripture} from "./concept-retrieval";
import {indexedEvidence} from "./scripture-index";
import {research,buildEvidence,type Evidence} from "./research";
import {searchCorpus} from "./search";
import {compileResearchContext,type ResearchContext} from "./research-context";
import {withAzbyka,type ResearchDepth} from "./federated-research";
import type {AzbykaProvider} from "./azbyka-provider";
export async function contextualResearch(query:string,context:ResearchContext,depth:ResearchDepth,provider:AzbykaProvider,local:typeof searchCorpus=searchCorpus,useIndex=local===searchCorpus,options:ResearchOptions={}){
 const plan=compileResearchContext(query,context);
 const base=await research(query,local)??(plan.usedHistory?await research(plan.references[0],local):null);
 if(!base)return null;
 if(plan.scope==="COMPARATIVE_REFERENCE")return {...await withAzbyka(base,query,depth,async()=>null),indexStatus:"NOT_REQUESTED" as const,context:{...plan,concepts:[],references:[],needsClarification:false}};
 const lexical=base.evidence.flatMap(e=>e.osis?[e.osis]:[]);
 let indexStatus:"AVAILABLE"|"UNAVAILABLE"|"NOT_REQUESTED"=useIndex?"AVAILABLE":"NOT_REQUESTED";
 let retrieval;
 try{retrieval=retrieveScripture(query,context,lexical,12,{useIndex,searchExpansion:options.searchExpansion});}
 catch{indexStatus="UNAVAILABLE";retrieval=retrieveScripture(query,context,lexical,12,{useIndex:false});}
 const {matches:concepts}=retrieval;
 const consensus=options.consensusRounds!==undefined&&useIndex&&indexStatus==="AVAILABLE"?consensusSearch(query,options.consensusRounds,retrieval):undefined;
 const ranked=consensus?.references??retrieval.references;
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
 const cap=depth==="compact"?24:12;
 const selected=evidence.slice(0,cap);
 const bounded=selected.filter(e=>!e.supportingFragmentId||selected.some(x=>x.id===e.supportingFragmentId));
 const pack=await withAzbyka({...base,evidence:bounded,indexStatus},query,depth,provider,ranked,depth==="compact"?24:16);
 const expanded=await expandResearch(pack.evidence,ranked,depth,recursiveResolver(useIndex&&indexStatus==="AVAILABLE",local===searchCorpus));
 return {...pack,evidence:expanded.evidence,evidenceStatus:expanded.evidence.length?"EVIDENCE_FOUND":"INSUFFICIENT_EVIDENCE",recursive:expanded.trace,consensus,patristicTexts:searchPatristicTexts(query,ranked,depth==="compact"?2:4),patristicCatalogue:patristicCatalogueLinks([...ranked,...expanded.evidence.flatMap(e=>e.osis?[e.osis]:[])]),azbykaDiscovery:azbykaDiscoveryLinks([...ranked,...expanded.evidence.flatMap(e=>e.osis?[e.osis]:[])]),azbykaSiteSearch,context:{...plan,concepts:concepts.map(({id,label,phrase})=>({id,label,phrase})),references:ranked,needsClarification:!ranked.length&&!evidence.length}};
}
