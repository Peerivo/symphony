import {parseReference,normalizeSearchText,prepareSearchQuery} from "./search-query";
import {externalCommentaryForVerse} from "./external-commentary";
import type {Evidence} from "./research";
import type {AzbykaProvider,PageReceipt} from "./azbyka-provider";
export const researchDepths={compact:{pages:1,bytes:3000},standard:{pages:3,bytes:10000},deep:{pages:5,bytes:30000}} as const;
export type ResearchDepth=keyof typeof researchDepths;
export function isDepth(value:unknown):value is ResearchDepth{return typeof value==="string"&&Object.hasOwn(researchDepths,value)}
function fromRef(raw:string){
 const ref=parseReference(raw);
 return ref?Array.from({length:Math.min(5,ref.endVerse-ref.verse+1)},(_,i)=>ref.book+"."+ref.chapter+"."+(ref.verse+i)):[];
}
export function azbykaReferences(query:string,evidence:readonly Evidence[],extra:readonly string[]=[]){
 const embedded=[...query.matchAll(/(?:[1-3]\s*)?[\p{L}]{1,30}\.?\s*\d{1,3}\s*[:.]\s*\d{1,3}(?:\s*[-–—]\s*\d{1,3})?/gu)].flatMap(m=>fromRef(m[0]));
 // Explicit, curated discovery hint for the Bethesda pericope; not model inference.
 const hints=(/вифезд|вифесд/iu.test(query)||(/купальн/iu.test(query)&&/перв/iu.test(query)&&/исцел/iu.test(query)))?["John.5.4","John.5.3","John.5.7","John.5.8"]:[];
 return [...new Set([...fromRef(query),...embedded,...extra.flatMap(fromRef),...evidence.flatMap(e=>e.osis?[e.osis]:[]),...hints])].filter(r=>!!externalCommentaryForVerse(r)).slice(0,12);
}
export function rankCommentary(query:string,candidates:readonly Evidence[]){
 const terms=prepareSearchQuery(query)?.terms??[];
 const score=(e:Evidence)=>{
  const words=normalizeSearchText(e.text).split(" ");
  return terms.reduce((n,t)=>n+(words.some(w=>w===t||(t.length>=5&&w.startsWith(t.slice(0,4))))?1:0),0);
 };
 const seen=new Set<string>(), authors=new Map<string,number>();
 const ranked=candidates.map((e,i)=>({e,i,score:score(e)})).sort((a,b)=>Number(a.e.sourceAuthority==="AUTHOR_COMMENTARY")-Number(b.e.sourceAuthority==="AUTHOR_COMMENTARY")||b.score-a.score||a.i-b.i);
 const selected:Evidence[]=[];
 for(const {e} of ranked){
  const key=normalizeSearchText(e.text),author=e.attribution??e.source;
  if(seen.has(key)||(authors.get(author)??0)>=2)continue;
  seen.add(key);authors.set(author,(authors.get(author)??0)+1);selected.push(e);
 }
 return selected;
}
export async function withAzbyka<T extends {evidence:Evidence[]}>(pack:T,query:string,depth:ResearchDepth,provider:AzbykaProvider,extra:readonly string[]=[],maxEvidence=24){
 const refs=azbykaReferences(query,pack.evidence,extra),pages:PageReceipt[]=[],candidates:Evidence[]=[];
 const deadline=Date.now()+12000;
 for(const osis of refs.slice(0,researchDepths[depth].pages)){
  if(Date.now()>deadline)break;
  const r=await provider(osis);if(!r)continue;
  const {evidence,...receipt}=r;pages.push(receipt);candidates.push(...evidence);
  if(["RATE_LIMITED","ROBOTS_DENIED","UNAVAILABLE"].includes(r.status))break;
 }
 const evidence=[...pack.evidence];let remaining=16000-evidence.reduce((n,e)=>n+e.text.length,0);
 const seen=new Set(evidence.map(e=>normalizeSearchText(e.text)));
 for(const e of rankCommentary(query,candidates)){
  const key=normalizeSearchText(e.text);
  if(evidence.length>=maxEvidence||e.text.length>remaining||seen.has(key))continue;
  evidence.push(e);seen.add(key);remaining-=e.text.length;
 }
 return {...pack,evidence,externalStatus:pages.some(p=>p.status==="TEXT_PERMITTED")?"TEXT_PERMITTED":pages.some(p=>p.status==="METADATA")?"METADATA":"LINK_ONLY",evidenceStatus:evidence.length?"EVIDENCE_FOUND":"INSUFFICIENT_EVIDENCE",azbyka:{depth,sourceBudgetBytes:researchDepths[depth].bytes,references:refs,pages,unfetched:refs.filter(r=>!pages.some(p=>p.osis===r)),selectedFragments:evidence.filter(e=>e.kind==="EXTERNAL_COMMENTARY").length}};
}
