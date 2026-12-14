import registry from "../fixtures/sources/azbyka-discovery-20261214.json";
export type CommentaryAuthority="PATRISTIC"|"AUTHOR_COMMENTARY";
export function reviewedCommentaryAuthority(raw:string|null|undefined):CommentaryAuthority|null{
 if(!raw)return null;
 try{
  const u=new URL(raw);
  if(u.origin!=="https://azbyka.ru"||u.username||u.password||u.search||!u.pathname.startsWith("/otechnik/"))return null;
  const path=u.pathname.split("/").filter(Boolean);
  for(const d of registry.documents){
   const parts=new URL(d.url).pathname.split("/").filter(Boolean);
   if(d.sourceAuthority==="PATRISTIC"&&parts[1]===path[1])return "PATRISTIC";
   if(d.sourceAuthority==="AUTHOR_COMMENTARY"&&path.length>=3&&parts[1]===path[1]&&parts[2]===path[2])return "AUTHOR_COMMENTARY";
  }
  return null;
 }catch{return null;}
}
export function azbykaDiscoveryLinks(refs:readonly string[]){
 const wanted=new Set(refs);
 return registry.documents.flatMap(d=>{
  if(d.sourceAuthority!=="PATRISTIC"&&d.sourceAuthority!=="AUTHOR_COMMENTARY")return [];
  const references=d.references.filter(r=>wanted.has(r));
  const url=new URL(d.url);
  return references.length&&url.origin==="https://azbyka.ru"?[{url:d.url,title:d.title,references,sourceAuthority:d.sourceAuthority as CommentaryAuthority,observedDate:registry.observedDate,mode:"LINK_ONLY" as const,editorialStatus:"DRAFT" as const}]:[];
 }).sort((a,b)=>Number(a.sourceAuthority==="AUTHOR_COMMENTARY")-Number(b.sourceAuthority==="AUTHOR_COMMENTARY")).slice(0,6);
}
export const azbykaSiteSearch={url:"https://azbyka.ru/sear/",mode:"USER_NAVIGATION" as const};
export function isReviewedSaintWork(raw:string|null){return reviewedCommentaryAuthority(raw)==="PATRISTIC"}
