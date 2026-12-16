import {validateSynthesis} from "./answer";
import {indexedEvidence,indexedVerse,searchIndex,searchSparseVectors} from "./scripture-index";
import {fuseReferences} from "./research-context";
import {parseReference} from "./search-query";
import {publicSearchByModelAddresses} from "./public-search";

const object=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==="object"&&!Array.isArray(x);
const keys=(x:Record<string,unknown>,k:string)=>Object.keys(x).sort().join(",")===k;
function expand(raw:string){
 const r=parseReference(raw);
 if(!r)return [];
 const a=Array.from({length:Math.min(16,r.endVerse-r.verse+1)},(_,i)=>r.book+"."+r.chapter+"."+(r.verse+i));
 return a.every(x=>!!indexedVerse(x))?a:[];
}
export function localSemanticCandidates(queries:readonly string[]){
 return fuseReferences(queries.flatMap(q=>[searchIndex(q,10).map(v=>v.osis),searchSparseVectors(q,10).map(v=>v.osis)]),12);
}
export function evaluateSinglePass(question:string,raw:unknown){
 const empty={status:"INVALID_PLAN" as const,localRefs:[] as string[],modelRefs:[] as string[],refs:[] as string[],statements:[] as {text:string;citations:{evidenceId:string;quote:string}[]}[],commentaries:0,summaries:0,localMs:0};
 if(!object(raw)||!keys(raw,"queries,references,statements,themes"))return empty;
 const strs=(x:unknown,n:number,max:number):x is string[]=>Array.isArray(x)&&x.length<=n&&x.every(t=>typeof t==="string"&&!!t.trim()&&t.length<=max);
 if(!strs(raw.queries,6,120)||!strs(raw.references,8,100)||!strs(raw.themes,3,160)||!Array.isArray(raw.statements)||raw.statements.length>2)return empty;
 const start=performance.now();
 const localRefs=localSemanticCandidates(raw.queries);
 const modelRefs=[...new Set(raw.references.flatMap(expand))].slice(0,16);
 const refs=[...new Set([...modelRefs.slice(0,5),...localRefs.slice(0,5),...modelRefs,...localRefs])].slice(0,16);
 const result=publicSearchByModelAddresses(question,refs);
 const base={...empty,localRefs,modelRefs,refs,commentaries:result?.directFeofan.length??0,summaries:result?.directFeofan.filter(c=>c.summary).length??0,localMs:Math.round(performance.now()-start)};
 if(!raw.statements.length)return {...base,status:"ABSTAINED" as const};
 let length=0;
 const statements=[];
 for(const s of raw.statements){
  if(!object(s)||!keys(s,"citations,text")||typeof s.text!=="string"||!s.text.trim()||!Array.isArray(s.citations)||!s.citations.length||s.citations.length>3)return {...base,status:"INVALID_ANSWER" as const};
  length+=s.text.length;const citations=[];
  for(const c of s.citations){
   if(!object(c)||!keys(c,"quote,reference")||typeof c.reference!=="string"||typeof c.quote!=="string")return {...base,status:"INVALID_ANSWER" as const};
   const a=expand(c.reference);if(a.length!==1||!refs.includes(a[0]))return {...base,status:"CITATION_FAILED" as const};
   const e=indexedEvidence(a[0]);if(!e)return {...base,status:"CITATION_FAILED" as const};
   citations.push({evidenceId:e.id,quote:c.quote});
  }
  statements.push({text:s.text,citations});
 }
 if(length>1000)return {...base,status:"INVALID_ANSWER" as const};
 const evidence=refs.flatMap(r=>{const e=indexedEvidence(r);return e?[e]:[]});
 const verified=validateSynthesis({statements},evidence);
 if(!verified)return {...base,status:"CITATION_FAILED" as const};
 // Literal quotation and address checks do NOT prove semantic entailment.
 return {...base,status:"QUOTES_VERIFIED_DRAFT" as const,statements:verified};
}
