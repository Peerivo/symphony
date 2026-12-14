import {normalizeSearchText,prepareSearchQuery,parseReference} from "./search-query";
import {searchIndex,indexedVerse} from "./scripture-index";
import {fuseReferences} from "./research-context";
export type SearchExpansion={queries:string[];references:string[]};
const plain=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
/** Optional model-authored retrieval hints, not authority or evidence. */
export function readSearchExpansion(raw:unknown):SearchExpansion|null{
 if(raw===undefined)return {queries:[],references:[]};
 if(!plain(raw)||Object.keys(raw).sort().join(",")!=="queries,references")return null;
 const {queries,references}=raw;
 if(!Array.isArray(queries)||queries.length>3||!queries.every(q=>typeof q==="string"&&q.length<=120&&!!prepareSearchQuery(q)))return null;
 if(!Array.isArray(references)||references.length>6||!references.every(r=>typeof r==="string"&&r.length<=32&&/^[1-3]?[A-Za-z]+\.[1-9]\d{0,2}\.[1-9]\d{0,2}$/.test(r)&&!!indexedVerse(r)))return null;
 return {queries:[...new Set(queries)],references:[...new Set(references)]};
}
// General question wrappers, not topic-specific answers. Preserve negation in the original query.
export function reformulateQuestion(query:string):string[]{
 if(parseReference(query)||!prepareSearchQuery(query))return [];
 const clean=normalizeSearchText(query)
 .replace(/^(?:подскажите|пожалуйста|скажите|объясните|расскажите)\s+/u,"")
 .replace(/^(?:где (?:в библии |в писании )?(?:сказано|написано|говорится)|что (?:говорит|сказано в) (?:библия|писание|библии|писании)|что об этом говорит писание|есть ли в библии|как понять)\s*/u,"")
 .replace(/^(?:о том что|о том|что|про)\s+/u,"");
 if(clean!==normalizeSearchText(query)&&clean.length>=4&&prepareSearchQuery(clean))return [clean];
 return [];
}
export function expansionCandidates(queries:readonly string[],hints:readonly string[]=[]){
 return fuseReferences([...queries.slice(0,4).map(q=>searchIndex(q,8).map(v=>v.osis)),hints],12);
}

// Reserve two early positions for a different retrieval route. These remain
// candidates for inspection, not proof of relevance or doctrinal conclusions.
export function diversifyCandidates(original:readonly string[],expanded:readonly string[],limit=12){
 const alternate=expanded.filter(r=>!original.slice(0,2).includes(r)).slice(0,2);
 return [...new Set([...original.slice(0,2),...alternate,...original.slice(2),...expanded])].slice(0,limit);
}

// Keep each valid direct address as a navigation hypothesis in the bounded
// result. It is not a relevance judgment or verified interpretation.
export function retainAddressHints(original:readonly string[],hints:readonly string[],limit=12){
 const direct=[...new Set(hints)].filter(r=>!!indexedVerse(r)).slice(0,Math.min(6,limit));
 if(!direct.length)return [...new Set(original)].slice(0,limit);
 const head=original.slice(0,2);
 return [...new Set([...head,...direct,...original])].slice(0,limit);
}
