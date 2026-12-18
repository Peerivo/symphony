import {indexedVerse,searchIndex,searchSparseVectors} from "./scripture-index";
import {fuseReferences} from "./research-context";
import {parseReference,prepareSearchQuery} from "./search-query";
import {publicSearch,publicSearchByModelAddresses} from "./public-search";
import type {PlannerModel} from "./semantic-planner";
const object=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==="object"&&!Array.isArray(x);
export function independentSearch(queries:readonly string[]){
 return fuseReferences([...new Set(queries)].flatMap(q=>[searchIndex(q,10).map(v=>v.osis),searchSparseVectors(q,10).map(v=>v.osis)]),12);
}
export function combineSearchCandidates(local:readonly string[],model:readonly string[],limit=16){
 // Reciprocal rank fusion, retain independent signals without hard-wiring model-first slots.
 const a=[...new Set(local)].filter(r=>!!indexedVerse(r)),b=[...new Set(model)].filter(r=>!!indexedVerse(r));
 return fuseReferences([a,b],limit);
}
export function readCompactSearch(raw:unknown){
 if(!object(raw)||Object.keys(raw).sort().join(",")!=="queries,references,themes")return null;
 const strings=(x:unknown,n:number,max:number):x is string[]=>Array.isArray(x)&&x.length<=n&&x.every(t=>typeof t==="string"&&!!t.trim()&&t.length<=max);
 if(!strings(raw.queries,6,120)||!strings(raw.references,8,100)||!strings(raw.themes,3,160))return null;
 const modelRefs=[...new Set(raw.references.flatMap(address=>{
  const r=parseReference(address);if(!r||r.verse!==r.endVerse||!indexedVerse(r.osis))return [];
  return [r.osis];
 }))];
 const localRefs=independentSearch(raw.queries);
 return {queries:raw.queries,localRefs,modelRefs,refs:combineSearchCandidates(localRefs,modelRefs)};
}
export async function fastPublicSearch(question:string,planner:PlannerModel){
 const q=question.trim();if(!q||q.length>300||!prepareSearchQuery(q))return null;
 const initial=publicSearch(q);
 if(!initial)return null;
 if(initial.answer)return {...initial,aiAnswer:null,aiStatus:"EDITORIAL_READY" as const};
 if(parseReference(q)||initial.retrievalStatus==="EXACT_QUOTE")return {...initial,aiAnswer:null,aiStatus:"SOURCES_READY" as const};
 let plan:ReturnType<typeof readCompactSearch>=null;
 try{plan=readCompactSearch(await planner({question:q,purpose:"auto",themes:[]}))}catch{/* No fabricated fallback. */}
 if(!plan)return {...initial,aiAnswer:null,aiStatus:"PLANNER_UNAVAILABLE" as const};
 const r=publicSearchByModelAddresses(q,plan.refs,[q,...plan.queries]);
 if(!r)return null;
 return {...r,aiAnswer:null,aiStatus:plan.refs.length?"SOURCES_READY" as const:"INSUFFICIENT_EVIDENCE" as const};
}
