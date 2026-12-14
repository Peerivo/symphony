import type {Evidence} from "./research";
import type {ResearchDepth} from "./federated-research";
import {explicitReferences} from "./research-context";
import {parseReference} from "./search-query";

export const recursiveBudgets={
 compact:{depth:0,nodes:0,roots:0,fanout:0,ms:0},
 standard:{depth:1,nodes:4,roots:2,fanout:3,ms:3500},
 deep:{depth:2,nodes:8,roots:3,fanout:3,ms:6000},
} as const;
export type Relation="ROOT"|"CONCEPT_LINK"|"PUBLISHED_GRAPH"|"COMMENTARY_CITATION";
export type Discovery={osis:string;relation:Exclude<Relation,"ROOT">;sourceId?:string};
export type Expansion={evidence:Evidence[];links:Discovery[];provider?:"DATABASE"|"INDEX"|"INDEX_DB_UNAVAILABLE"|"NONE"};
export type ExpandReference=(osis:string,signal:AbortSignal)=>Promise<Expansion>;
type Node={osis:string;level:number;parent:string|null;relation:Relation;sourceId?:string};
type Step=Node&{status:"FOUND"|"EMPTY"|"UNAVAILABLE"|"TIMEOUT";added:number;provider?:Expansion["provider"]};
const valid=(s:string)=>parseReference(s)?.osis===s;
export function citedReferences(e:Evidence):Discovery[]{
 if(e.truncated||e.modelEligible!==true||!["SOURCE_FRAGMENT","EXTERNAL_COMMENTARY"].includes(e.kind))return [];
 return explicitReferences(e.text).filter(r=>r!==e.osis).slice(0,3).map(osis=>({osis,relation:"COMMENTARY_CITATION",sourceId:e.id}));
}
export async function expandResearch(initial:readonly Evidence[],roots:readonly string[],depth:ResearchDepth,resolve:ExpandReference){
 const b=recursiveBudgets[depth],evidence=[...initial],steps:Step[]=[];
 const seen=new Set<string>(),ids=new Set(initial.map(e=>e.id)),verses=new Set(initial.flatMap(e=>e.osis&&e.kind==="SCRIPTURE"?[e.osis]:[]));
 const queue:Node[]=[],contextPool:Evidence[]=[];
 const levels=new Map<number,number>();let omitted=0,contextAdded=0;
 let remaining=16000-initial.reduce((n,e)=>n+e.text.length,0);
 const add=(e:Evidence)=>{
  if(ids.has(e.id)||evidence.length>=24||e.text.length>remaining||!e.text.trim()||(e.kind==="SCRIPTURE"&&e.osis&&verses.has(e.osis))||(e.supportingFragmentId&&!ids.has(e.supportingFragmentId)))return false;
  evidence.push(e);ids.add(e.id);remaining-=e.text.length;
  if(e.kind==="SCRIPTURE"&&e.osis)verses.add(e.osis);
  return true;
 };
 const schedule=(node:Node)=>{
  if(node.level>b.depth||!valid(node.osis)||seen.has(node.osis))return false;
  const quota=depth==="deep"?[3,3,2][node.level]:[2,2][node.level];
  if(seen.size>=b.nodes||(levels.get(node.level)??0)>=quota){omitted++;return false;}
  queue.push(node);seen.add(node.osis);levels.set(node.level,(levels.get(node.level)??0)+1);return true;
 };
 const result=(stop:string)=>{
  // Keep the search breadth available for citations and cross-references first;
  // nearby verse context fills unused evidence slots at the end.
  for(const e of contextPool)if(add(e))contextAdded++;
  return {evidence,trace:{version:1,depth,limits:b,steps,stop,pending:queue.length,omitted,contextAdded}};
 };
 if(!b.nodes)return result("COMPACT");
 for(const osis of roots.slice(0,b.roots))schedule({osis,level:0,parent:null,relation:"ROOT"});
 for(const e of initial)for(const d of citedReferences(e))schedule({...d,level:1,parent:e.osis??null});
 const deadline=Date.now()+b.ms;
 while(queue.length&&remaining>0&&evidence.length<24){
  const left=deadline-Date.now();if(left<=0)return result("DEADLINE");
  const level=queue[0].level,batch:Node[]=[];
  while(batch.length<2&&queue[0]?.level===level)batch.push(queue.shift()!);
  const completed=await Promise.all(batch.map(async node=>{
   const controller=new AbortController();let timer:ReturnType<typeof setTimeout>|undefined;
   try{
    const data=await Promise.race([resolve(node.osis,controller.signal),new Promise<never>((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error("deadline"))},left)})]);
    return {node,data,status:"FOUND" as const};
   }catch{return {node,data:null,status:controller.signal.aborted?"TIMEOUT" as const:"UNAVAILABLE" as const}}
   finally{if(timer)clearTimeout(timer)}
  }));
  // Process in scheduling order, not network completion order.
  for(const {node,data,status} of completed){
   if(!data){steps.push({...node,status,added:0});continue;}
   let added=0;
   for(const e of data.evidence){
    if(e.kind==="SCRIPTURE"&&e.osis!==node.osis){contextPool.push(e);continue;}
    if(added<3&&add(e))added++;
   }
   steps.push({...node,status:data.evidence.length||data.links.length?"FOUND":"EMPTY",added,provider:data.provider});
   const links=[...data.links,...data.evidence.filter(e=>ids.has(e.id)).flatMap(citedReferences)];
   let branches=0;for(const d of links){if(branches>=b.fanout)break;if(schedule({...d,parent:node.osis,level:node.level+1}))branches++;}
  }
  if(completed.some(x=>x.status==="TIMEOUT"))return result("DEADLINE");
 }
 return result(queue.length?"EVIDENCE_LIMIT":omitted>0?"NODE_LIMIT":"EXHAUSTED");
}
