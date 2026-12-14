import registry from "../fixtures/sources/azbyka-discovery-20261214.json";
export function azbykaDiscoveryLinks(refs:readonly string[]){
 const wanted=new Set(refs);
 return registry.documents.filter(d=>d.saintCorpusEligible===true).flatMap(d=>{
  const references=d.references.filter(r=>wanted.has(r));
  const url=new URL(d.url);
  return references.length&&url.origin==="https://azbyka.ru"?[{url:d.url,title:d.title,references,observedDate:registry.observedDate,mode:"LINK_ONLY" as const,editorialStatus:"DRAFT" as const}]:[];
 }).slice(0,6);
}
export const azbykaSiteSearch={url:"https://azbyka.ru/sear/",mode:"USER_NAVIGATION" as const};

// Reviewed author identities, not title heuristics or user-supplied URLs.
export function isReviewedSaintWork(raw:string|null){
 if(!raw)return false;
 try{
  const u=new URL(raw);
  if(u.origin!=="https://azbyka.ru"||u.username||u.password)return false;
  return registry.documents.some(d=>d.saintCorpusEligible===true&&new URL(d.url).pathname.split("/")[2]===u.pathname.split("/")[2]&&u.pathname.startsWith("/otechnik/"));
 }catch{return false;}
}
