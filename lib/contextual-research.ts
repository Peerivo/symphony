import {indexedEvidence,searchIndex} from "./scripture-index";
import {research,buildEvidence,type Evidence} from "./research";
import {searchCorpus} from "./search";
import {compileResearchContext,fuseReferences,type ResearchContext} from "./research-context";
import {withAzbyka,type ResearchDepth} from "./federated-research";
import type {AzbykaProvider} from "./azbyka-provider";
export async function contextualResearch(query:string,context:ResearchContext,depth:ResearchDepth,provider:AzbykaProvider,local:typeof searchCorpus=searchCorpus,useIndex=local===searchCorpus){
 const plan=compileResearchContext(query,context);
 const base=await research(query,local)??(plan.usedHistory?await research(plan.references[0],local):null);
 if(!base)return null;
 if(plan.scope==="COMPARATIVE_REFERENCE")return {...await withAzbyka(base,query,depth,async()=>null),indexStatus:"NOT_REQUESTED" as const,context:{...plan,references:[],needsClarification:false}};
 const lexical=base.evidence.flatMap(e=>e.osis?[e.osis]:[]);
 let indexStatus:"AVAILABLE"|"UNAVAILABLE"|"NOT_REQUESTED"="NOT_REQUESTED", indexRefs:string[]=[];
 if(useIndex){
  try{indexRefs=plan.usedHistory?[]:searchIndex(query).map(v=>v.osis);indexStatus="AVAILABLE"}
  catch{indexStatus="UNAVAILABLE"}
 }
 const fused=fuseReferences([plan.references,lexical,indexRefs]);
 // A clear curated topic or explicit follow-up supplies the first candidate; weaker lexical matches cannot displace it.
 const ranked=plan.explicitReferences.length?plan.explicitReferences:plan.usedHistory?plan.references:
  [...new Set([...(plan.topics.length?plan.references.slice(0,1):[]),...fused])].slice(0,12);
 const evidence:Evidence[]=[...base.evidence];
 let remaining=16000-evidence.reduce((n,e)=>n+e.text.length,0);
 const additional=ranked.filter(ref=>!evidence.some(e=>e.osis===ref)).slice(0,depth==="compact"?2:depth==="standard"?4:6);
 const deadline=Date.now()+7000;
 for(const ref of additional){
  if(Date.now()>deadline||evidence.length>=24||remaining<=0)break;
  try{
   const r=await local(ref);
   for(const e of buildEvidence({...r,verses:r.verses.filter(v=>v.osis===ref),claims:[],fragments:[],questions:[]})){
    if(evidence.length>=24||e.text.length>remaining||evidence.some(x=>x.id===e.id))continue;
    evidence.push(e);remaining-=e.text.length;
   }
  }catch{/* An unavailable local source never invents text. */}
  if(useIndex&&indexStatus==="AVAILABLE"&&!evidence.some(e=>e.osis===ref)){
   try{const e=indexedEvidence(ref);if(e&&evidence.length<24&&e.text.length<=remaining){evidence.push(e);remaining-=e.text.length;}}
   catch{indexStatus="UNAVAILABLE"}
  }
 }
 const rank=new Map(ranked.map((r,i)=>[r,i]));
 evidence.sort((a,b)=>(rank.get(a.osis??"")??100)-(rank.get(b.osis??"")??100));
 const pack=await withAzbyka({...base,evidence,indexStatus},query,depth,provider,ranked);
 return {...pack,context:{...plan,references:ranked,needsClarification:!ranked.length&&!evidence.length}};
}
