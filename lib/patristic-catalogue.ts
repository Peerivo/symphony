import {feofanCatalogueLinks} from "./feofan-catalogue";
import snapshot from "../fixtures/sources/azbyka-mcp-pilot-20261215.json";
import {externalCommentaryForVerse} from "./external-commentary";
type Row=typeof snapshot.records[number];
const byId=<T extends {id:number|string}>(xs:readonly T[])=>new Map(xs.map(x=>[String(x.id),x]));
const authors=byId(snapshot.authors),sources=byId(snapshot.sources),records=byId(snapshot.records),verses=byId(snapshot.verses),chapters=byId(snapshot.chapters),books=byId(snapshot.books);
const relations=new Set(snapshot.relations.map(x=>x.author+":"+x.source));
const safe=(s:string|null|undefined)=>{try{const u=new URL(s??"");return u.origin==="https://azbyka.ru"&&!u.username&&!u.password&&u.pathname.startsWith("/otechnik/")&&!u.search?u.href:null}catch{return null}};
const paths:Record<number,string>={76:"Ioann_Zlatoust",133:"Feodorit_Kirskij",307:"Feofilakt_Bolgarskij"};
const sourcePath=(url:string,author:number)=>{const p=new URL(url).pathname.split("/");return p[2]===paths[author]&&!p.some(x=>/^(dubia|spuria)$/i.test(x))};
export function catalogueStats(){return {authorCount:authors.size,sourceCount:sources.size,sourceUrlCount:new Set(snapshot.sources.map(x=>x.url)).size,recordCount:records.size,linkCount:snapshot.links.length,upstreamBooks:books.size,upstreamRecordCounts:snapshot.counts,rights:"REVIEW_REQUIRED",bodyCount:0};}
function address(l:typeof snapshot.links[number]){
 const v=verses.get(String(l.verse)),c=v&&chapters.get(String(v.chapter)),b=c&&books.get(String(c.book));
 if(!v||!c||!b||v.slug!==b.slug+"."+c.number+":"+v.number)throw Error("upstream_address_mismatch");
 return v.slug;
}
export function validatePatristicCatalogue(){
 if(authors.size!==snapshot.authors.length||sources.size!==snapshot.sources.length||records.size!==snapshot.records.length||verses.size!==snapshot.verses.length||chapters.size!==snapshot.chapters.length||books.size!==snapshot.books.length||new Set(snapshot.links.map(x=>x.id)).size!==snapshot.links.length||snapshot.linkTotal!==snapshot.links.length)throw Error("catalogue_duplicate_or_missing");
 for(const x of snapshot.relations)if(!authors.has(String(x.author))||!sources.has(String(x.source)))throw Error("missing_author_source");
 for(const x of snapshot.records)if(!authors.has(String(x.interpretation))||!sources.has(String(x.source))||!relations.has(x.interpretation+":"+x.source))throw Error("missing_record_source");
 for(const l of snapshot.links){if(!records.has(String(l.interpretationTranslation)))throw Error("missing_record");address(l)}
 return catalogueStats();
}
const links=new Map<string,Row[]>();
for(const l of snapshot.links){const a=address(l),r=records.get(String(l.interpretationTranslation));if(r)links.set(a,[...links.get(a)??[],r])}
export function patristicCatalogueLinks(refs:readonly string[],limit=18){
 const result=[],seen=new Set<number>();
 for(const osis of refs.slice(0,24)){
  const ref=externalCommentaryForVerse(osis);if(!ref)continue;
  const raw=new URL(ref.url).search.slice(1).replace(/=$/,"");
  for(const r of links.get(raw)??[]){
   if(seen.has(r.id))continue;
   const author=authors.get(String(r.interpretation)),source=sources.get(String(r.source)),url=safe(r.quoteUrl)||safe(source?.url);
   if(!author||author.hidden||!source||!url||!relations.has(r.interpretation+":"+r.source)||!sourcePath(url,r.interpretation))continue;
   seen.add(r.id);
   result.push({recordId:r.id,authorId:author.id,author:author.title.trim(),sourceId:source.id,title:source.title,url,reference:osis,upstreamAddress:raw,alignment:"ADDRESS_ONLY" as const,mode:"LINK_ONLY" as const,rights:"REVIEW_REQUIRED" as const,editorialStatus:"DRAFT" as const});
   if(result.length>=limit)return result;
  }
 }
 return [...result,...feofanCatalogueLinks(refs,limit-result.length)].slice(0,limit);
}
