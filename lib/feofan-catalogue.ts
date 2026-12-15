import data from "../fixtures/sources/azbyka-feofan-catalogue-20261215.json";
import p0 from "../fixtures/sources/azbyka-feofan-links-0.json";
import p1 from "../fixtures/sources/azbyka-feofan-links-500.json";
import p2 from "../fixtures/sources/azbyka-feofan-links-1000.json";
import p3 from "../fixtures/sources/azbyka-feofan-links-1500.json";
import p4 from "../fixtures/sources/azbyka-feofan-links-2000.json";
import pilot from "../fixtures/sources/azbyka-mcp-pilot-20261215.json";
import {AZBYKA_BOOK_ALIASES,externalCommentaryForVerse} from "./external-commentary";
import {indexedVerse} from "./scripture-index";
const pages=[p0,p1,p2,p3,p4];
const records=new Map(data.records.map(r=>[r.id,r]));
const sources=new Map(data.sources.map(s=>[s.id,s]));
const books=new Map(pilot.books.map(b=>[Number(b.id),b]));
const reverse=new Map(Object.entries(AZBYKA_BOOK_ALIASES).map(([osis,slug])=>[slug,osis]));
const relations=new Set(data.relations.map(r=>r.author+":"+r.source));
type Link={recordId:number;upstreamAddress:string};
let cache:{byVerse:Map<string,Link[]>;stats:{records:number;sourceCount:number;links:number;distinctUpstreamVerses:number;canonicalAddresses:number;outsideCanon:number;missingLocalAddress:number;missingLocalAddresses:string[];unsourcedRecords:number}}|undefined;
function load(){
 if(cache)return cache;
 if(data.authors.length!==1||data.authors[0].id!==190||data.authors[0].hidden||records.size!==data.records.length||records.size!==data.counts["190"]||sources.size!==data.sources.length)throw Error("feofan_catalogue_identity");
 for(const r of data.records)if(r.interpretation!==190||r.lang!==2||r.source!==null&&(!sources.has(r.source)||!relations.has("190:"+r.source)))throw Error("feofan_source_relation");
 const byVerse=new Map<string,Link[]>(),linkIds=new Set<number>(),seenRecords=new Set<number>(),upstream=new Set<string>(),outside=new Set<string>(),missing=new Set<string>();
 const ordered:number[]=[];
 for(const page of pages){
  if(page.offset!==ordered.length||page.links.length!==page.linkTotal)throw Error("feofan_page");
  ordered.push(...page.recordIds);
  const localRecords=new Set(page.recordIds),verses=new Map(page.verses.map(v=>[v.id,v])),chapters=new Map(page.chapters.map(c=>[c.id,c]));
  for(const l of page.links){
   const v=verses.get(l.verse),c=v&&chapters.get(v.chapter),b=c&&books.get(c.book);
   if(!v||!c||!b||v.slug!==b.slug+"."+c.number+":"+v.number||linkIds.has(l.id)||!localRecords.has(l.interpretationTranslation)||!records.has(l.interpretationTranslation))throw Error("feofan_address_integrity");
   linkIds.add(l.id);seenRecords.add(l.interpretationTranslation);upstream.add(v.slug);
   const canonical=reverse.get(b.slug);
   if(!b.canonical||!canonical){outside.add(v.slug);continue}
   const osis=canonical+"."+c.number+"."+v.number;
   if(!indexedVerse(osis)){missing.add(v.slug);continue}
   byVerse.set(osis,[...byVerse.get(osis)??[],{recordId:l.interpretationTranslation,upstreamAddress:v.slug}]);
  }
 }
 if(ordered.length!==records.size||ordered.some((id,i)=>id!==data.records[i].id)||seenRecords.size!==records.size)throw Error("feofan_catalogue_incomplete");
 return cache={byVerse,stats:{records:records.size,sourceCount:sources.size,links:linkIds.size,distinctUpstreamVerses:upstream.size,canonicalAddresses:byVerse.size,outsideCanon:outside.size,missingLocalAddress:missing.size,missingLocalAddresses:[...missing].sort(),unsourcedRecords:data.records.filter(r=>r.source===null).length}};
}
export function feofanCatalogueStats(){return load().stats}

function sourceUrl(raw:string|null){
 try{const u=new URL(raw??"");return u.origin==="https://azbyka.ru"&&!u.username&&!u.password&&!u.search&&u.pathname.split("/")[1]==="otechnik"&&u.pathname.split("/")[2]==="Feofan_Zatvornik"?u.href:null}catch{return null}
}
export function feofanCatalogueLinks(refs:readonly string[],limit=18){
 if(limit<=0)return [];
 const {byVerse}=load(),seen=new Set<number>(),out=[];
 for(const reference of [...new Set(refs)].slice(0,24)){
  const verseUrl=externalCommentaryForVerse(reference)?.url;if(!verseUrl)continue;
  for(const l of byVerse.get(reference)??[]){
   if(seen.has(l.recordId))continue;
   const r=records.get(l.recordId)!,s=r.source===null?undefined:sources.get(r.source);
   const workUrl=sourceUrl(r.quoteUrl)||sourceUrl(s?.url??null);
   seen.add(l.recordId);
   out.push({recordId:r.id,authorId:190,author:data.authors[0].title.trim(),sourceId:r.source,title:s?.title??"Толкование (произведение не указано)",url:workUrl??verseUrl,verseUrl,reference,upstreamAddress:l.upstreamAddress,alignment:"ADDRESS_ONLY" as const,mode:"LINK_ONLY" as const,rights:"REVIEW_REQUIRED" as const,editorialStatus:"DRAFT" as const,sourceStatus:s?"REGISTERED" as const:"UNSPECIFIED" as const});
   if(out.length>=Math.min(50,Math.max(1,limit)))return out;
  }
 }
 return out;
}
