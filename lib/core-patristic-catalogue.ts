import data from "../fixtures/sources/azbyka-core-expanded-records-20261215.json";
import p76 from "../fixtures/sources/azbyka-core-links-76.json";
import p307 from "../fixtures/sources/azbyka-core-links-307.json";
import p133 from "../fixtures/sources/azbyka-core-links-133.json";
import pilot from "../fixtures/sources/azbyka-mcp-pilot-20261215.json";
import {AZBYKA_BOOK_ALIASES,externalCommentaryForVerse} from "./external-commentary";
import {indexedVerse} from "./scripture-index";
const pages=[p76,p307,p133];
const authors=new Map(pilot.authors.map(a=>[a.id,a]));
const sources=new Map(pilot.sources.map(s=>[s.id,s]));
const records=new Map(data.records.map(r=>[r.id,r]));
const books=new Map(pilot.books.map(b=>[Number(b.id),b]));
const reverse=new Map(Object.entries(AZBYKA_BOOK_ALIASES).map(([k,v])=>[v,k]));
const relations=new Set(pilot.relations.map(x=>x.author+":"+x.source));
const paths:Record<number,string>={76:"Ioann_Zlatoust",307:"Feofilakt_Bolgarskij",133:"Feodorit_Kirskij"};
type Link={recordId:number;upstreamAddress:string};
function build(){
 if(records.size!==data.records.length)throw Error("core_duplicate_record");
 const byVerse=new Map<string,Link[]>(),linkIds=new Set<number>(),seen=new Set<number>();
 const stats=[];
 for(const page of pages){
  const rs=data.records.filter(r=>r.interpretation===page.author);
  if(!authors.has(page.author)||page.recordIds.length!==rs.length||page.recordIds.some((id,i)=>id!==rs[i].id)||page.links.length!==page.linkTotal)throw Error("core_page");
  for(const r of rs)if(r.lang!==2||r.source!==null&&(!sources.has(r.source)||!relations.has(r.interpretation+":"+r.source)))throw Error("core_source");
  const ids=new Set(page.recordIds),vs=new Map(page.verses.map(v=>[v.id,v])),cs=new Map(page.chapters.map(c=>[c.id,c]));
  const valid=new Set<string>(),missing=new Set<string>(),outside=new Set<string>(),linked=new Set<number>();
  for(const l of page.links){
   const v=vs.get(l.verse),c=v&&cs.get(v.chapter),b=c&&books.get(c.book);
   if(!v||!c||!b||v.slug!==b.slug+"."+c.number+":"+v.number||linkIds.has(l.id)||!ids.has(l.interpretationTranslation))throw Error("core_link");
   linkIds.add(l.id);linked.add(l.interpretationTranslation);seen.add(l.interpretationTranslation);
   const canonical=reverse.get(b.slug);
   if(!b.canonical||!canonical){outside.add(v.slug);continue}
   const osis=canonical+"."+c.number+"."+v.number;
   if(!indexedVerse(osis)){missing.add(v.slug);continue}
   valid.add(osis);byVerse.set(osis,[...byVerse.get(osis)??[],{recordId:l.interpretationTranslation,upstreamAddress:v.slug}]);
  }
  if(linked.size!==ids.size)throw Error("core_unlinked");
  stats.push({author:page.author,records:ids.size,links:page.linkTotal,canonicalAddresses:valid.size,missing:[...missing],outside:[...outside],unsourced:rs.filter(r=>r.source===null).length});
 }
 if(seen.size!==records.size)throw Error("core_incomplete");
 return {byVerse,stats:{records:records.size,links:linkIds.size,canonicalAddresses:byVerse.size,authors:stats,upstreamCounts:data.counts}};
}
let cache:ReturnType<typeof build>|undefined;
function load(){return cache??=build()}
export function expandedCoreCatalogueStats(){return load().stats}

function safe(raw:string|null|undefined,author:number){
 try{const u=new URL(raw??"");const p=u.pathname.split("/");return u.origin==="https://azbyka.ru"&&!u.username&&!u.password&&!u.search&&p[1]==="otechnik"&&p[2]===paths[author]&&!p.some(x=>/^(dubia|spuria)$/i.test(x))?u.href:null}catch{return null}
}
export function expandedCoreCatalogueLinks(refs:readonly string[],limit=18){
 if(limit<=0)return [];
 const seen=new Set<number>(),out=[];
 const {byVerse}=load();
 for(const reference of [...new Set(refs)].slice(0,24)){
  const verseUrl=externalCommentaryForVerse(reference)?.url;if(!verseUrl)continue;
  for(const l of byVerse.get(reference)??[]){
   if(seen.has(l.recordId))continue;
   const r=records.get(l.recordId)!,a=authors.get(r.interpretation)!,s=r.source===null?undefined:sources.get(r.source);
   if(a.hidden)continue;
   // Do not surface known disputed author paths as an attributed work.
   if([r.quoteUrl,s?.url].some(x=>x&&/\/(?:dubia|spuria)(?:\/|$)/i.test(x)))continue;
   const workUrl=safe(r.quoteUrl,r.interpretation)||safe(s?.url,r.interpretation);
   if(s&&!workUrl&&s.url)continue;
   seen.add(l.recordId);
   out.push({recordId:r.id,authorId:a.id,author:a.title.trim(),sourceId:r.source,title:s?.title??"Толкование (произведение не указано)",url:workUrl??verseUrl,verseUrl,reference,upstreamAddress:l.upstreamAddress,alignment:"ADDRESS_ONLY" as const,mode:"LINK_ONLY" as const,rights:"REVIEW_REQUIRED" as const,editorialStatus:"DRAFT" as const,sourceStatus:s?"REGISTERED" as const:"UNSPECIFIED" as const});
   if(out.length>=Math.min(50,Math.max(1,limit)))return out;
  }
 }
 return out;
}
