import {research,buildEvidence,type Evidence} from "./research";
import {searchCorpus} from "./search";
import {compileResearchContext,fuseReferences,type ResearchContext} from "./research-context";
import {withAzbyka,type ResearchDepth} from "./federated-research";
import type {AzbykaProvider} from "./azbyka-provider";
export async function contextualResearch(query:string,context:ResearchContext,depth:ResearchDepth,provider:AzbykaProvider,local:typeof searchCorpus=searchCorpus){
 const plan=compileResearchContext(query,context);
 const base=await research(query,local)??(plan.usedHistory?await research(plan.references[0],local):null);
 if(!base)return null;
 if(plan.scope==="COMPARATIVE_REFERENCE")return {...await withAzbyka(base,query,depth,async()=>null),context:{...plan,references:[],needsClarification:false}};
 const lexical=base.evidence.flatMap(e=>e.osis?[e.osis]:[]);
 const ranked=plan.explicitReferences.length?plan.explicitReferences:fuseReferences([plan.references,lexical]);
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
 }
 const pack=await withAzbyka({...base,evidence},query,depth,provider,ranked);
 return {...pack,context:{...plan,references:ranked,needsClarification:!ranked.length&&!evidence.length}};
}
