import {AZBYKA_BOOK_ALIASES,externalCommentaryForVerse} from "./external-commentary";
import {indexedVerse} from "./scripture-index";
import type {AzbykaProvider} from "./azbyka-provider";

// The host supplies its already authenticated MCP transport after tools/list.
// Only biblia_list, never an editor operation. No model or visitor input as a filter.
type Entity="Verse"|"VerseToInterp"|"InterpretationTranslation";
type List=(tool:"biblia_list",input:{entity:Entity;where:Record<string,unknown>;limit:number;fields:string[]},signal:AbortSignal)=>Promise<unknown>;
const authors=new Map([
 [76,["Свт. Иоанн Златоуст","Ioann_Zlatoust"]],
 [307,["Блж. Феофилакт Болгарский","Feofilakt_Bolgarskij"]],
 [133,["Блж. Феодорит Кирский","Feodorit_Kirskij"]]
]);
const row=(x:unknown):x is Record<string,unknown>=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const numeric=(n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>0;
export function withMcpLinks(list:List,fallback:AzbykaProvider,budget:()=>Promise<void>):AzbykaProvider{
 return async osis=>{
  const verse=indexedVerse(osis),link=externalCommentaryForVerse(osis);
  if(!verse||!link)return null;
  const slug=AZBYKA_BOOK_ALIASES[verse.book]+"."+verse.chapter+":"+verse.number;
  const signal=AbortSignal.timeout(3500);
  async function get(entity:Entity,where:Record<string,unknown>,fields:string[],limit=50){
   signal.throwIfAborted();
   await budget();
   const data=await list("biblia_list",{entity,where,fields,limit},signal);
   if(!row(data)||data.entity!==entity||!Array.isArray(data.items)||data.items.length>limit||
    !data.items.every(row)||signal.aborted)throw Error("invalid_mcp_list");
   return data.items as Record<string,unknown>[];
  }
  try{
   const [v]=await get("Verse",{slug},["slug"],1);
   if(!v||v.slug!==slug||!numeric(v.id))throw Error("verse_identity");
   const bindings=await get("VerseToInterp",{verse:v.id},["verse","interpretationTranslation"]);
   const ids=bindings.flatMap(b=>b.verse===v.id&&numeric(b.interpretationTranslation)?[b.interpretationTranslation]:[]);
   if(!ids.length)throw Error("no_links");
   const records=await get("InterpretationTranslation",{id:ids,interpretation:[...authors.keys()]},["interpretation","source","quoteUrl"]);
   const seen=new Set<string>();
   const links=records.flatMap(r=>{
    if(!numeric(r.id)||!ids.includes(r.id)||!numeric(r.source)||!numeric(r.interpretation)||typeof r.quoteUrl!=="string")return [];
    const author=authors.get(r.interpretation);
    if(!author||r.quoteUrl.length>512)return [];
    const url=new URL(r.quoteUrl);
    const root="https://azbyka.ru/otechnik/"+author[1]+"/";
    if(!url.href.startsWith(root)||url.search||!/^[-a-zA-Z0-9_/.]+$/.test(url.pathname)||
     /\/(?:dubia|spuria)(?:\/|$)/i.test(url.pathname)||seen.has(url.href))return [];
    seen.add(url.href);
    return [{id:"azbyka:"+r.interpretation+":"+r.source+":"+r.id,name:author[0],url:root,
      workUrl:url.href,workTitle:null,status:"LINK_ONLY" as const,sourceAuthority:"PATRISTIC" as const}];
   });
   if(links.length)return {osis,url:link.url,status:"METADATA",authors:links,evidence:[]};
  }catch{/* No tool text, credential or remote error enters the evidence packet. */}
  return fallback(osis);
 };
}
