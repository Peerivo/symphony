import summaries from "../fixtures/patristic/section-summaries-v1.json";
import daily from "../fixtures/patristic/feofan-1881/sections.json";
import dailyRights from "../fixtures/patristic/feofan-1881/grants.json";
import type {Evidence} from "./research";
import {createHash} from "node:crypto";
import sermons from "../fixtures/patristic/feofan-1863/sections.json";
import sermonRights from "../fixtures/patristic/feofan-1863/grants.json";
import {parseReference,prepareSearchQuery,normalizeSearchText} from "./search-query";
import {indexedVerse,indexedChapter} from "./scripture-index";
import {stem} from "./scripture-lexicon";
const sha=(s:string)=>createHash("sha256").update(s).digest("hex");
const sections=[...sermons.map(s=>({...s,readingHeading:""})),...daily];
type Section=typeof sections[number];
const grantById=new Map([...sermonRights.grants,...dailyRights.grants].map(g=>[g.sectionId,g]));
function allowed(s:Section){
 const g=grantById.get(s.id);
 return !!g&&g.status==="PUBLIC_DOMAIN"&&g.store&&g.index&&g.display&&g.model&&g.author===s.author&&g.work===s.work&&g.edition===s.edition&&g.url===s.url&&g.sha256===s.sha256&&sha(s.text)===s.sha256;
}
const summaryById=new Map(summaries.records.map(r=>[r.sectionId,r]));
/** Derived draft only; never use as a verbatim quotation or evidence. */
export function patristicSectionSummary(id:string){
 const s=sections.find(x=>x.id===id),r=summaryById.get(id);
 if(!s||!r||!allowed(s)||r.sourceSha256!==s.sha256||r.status!=="DRAFT"||!r.summary.trim()||r.summary.length>400)return null;
 return {text:r.summary,status:"DRAFT" as const,sourceSha256:r.sourceSha256,method:r.method};
}
export function patristicSummaryCoverage(){
 const eligible=sections.filter(allowed);
 const ready=eligible.filter(s=>patristicSectionSummary(s.id)).length;
 return {eligible:eligible.length,draftSummaries:ready,pending:eligible.length-ready};
}
/** Offline editorial jobs only; rights and checksums are checked before model input. */
export function patristicSummarySources(){
 return sections.filter(allowed).map(s=>({sectionId:s.id,sourceSha256:s.sha256,author:s.author,work:s.work,locator:s.locator,text:s.text}));
}
/** Search cached editorial thoughts; matches are navigation candidates, never quotations. */
export function searchPatristicSummaries(queries:readonly string[],excluded:readonly string[]=[],limit=3){
 const skip=new Set(excluded);
 const docs=sections.flatMap(s=>{
  if(skip.has(s.id))return [];
  const summary=patristicSectionSummary(s.id);
  return summary?[{section:s,summary,words:new Set(tokens(summary.text))}]:[];
 });
 const terms=[...new Set(queries.slice(0,7).flatMap(q=>{const parsed=prepareSearchQuery(q);return parsed&&!parsed.reference?parsed.terms.map(stem):[]}))];
 if(terms.length<2||!docs.length)return [];
 const idf=new Map(terms.map(t=>[t,Math.log(1+(docs.length+1)/(docs.filter(d=>d.words.has(t)).length+1))]));
 const ranked=docs.flatMap(d=>{
  const hits=terms.filter(t=>d.words.has(t));
  if(hits.length<2)return [];
  return [{...d,score:hits.reduce((n,t)=>n+(idf.get(t)??0),0)}];
 }).sort((a,b)=>b.score-a.score||a.section.id.localeCompare(b.section.id));
 return ranked.slice(0,Math.min(3,Math.max(0,Math.floor(limit)))).map(({section:s,summary})=>({id:s.id,author:s.author,work:s.work,locator:s.locator,url:s.url,text:s.text,summary,checksum:s.sha256,linkedLabels:[] as string[],relation:"SUMMARY_CANDIDATE" as const}));
}
function citationSequence(raw:string){
 let rest=raw,book="",chapter=0;const out:string[]=[];
 while(rest){
  const first=rest.match(/^((?:[1-3]\s*)?[А-Яа-яЁё]{1,25})\.?\s*(\d{1,3})\s*[,.:]\s*(\d{1,3}(?:\s*[-–—]\s*\d{1,3})?)(?=\s*[,;]|$)/u);
  const continuation=book?rest.match(/^(?:(\d{1,3})\s*:\s*)?(\d{1,3}(?:\s*[-–—]\s*\d{1,3})?)(?=\s*[,;]|$)/u):null;
  let consumed="",verse="";
  if(first){book=first[1];chapter=Number(first[2]);verse=first[3];consumed=first[0]}
  else if(continuation){if(continuation[1])chapter=Number(continuation[1]);verse=continuation[2];consumed=continuation[0]}
  else return null;
  const r=parseReference(book+" "+chapter+":"+verse);
  if(!r)return null;
  const ids=Array.from({length:r.endVerse-r.verse+1},(_,i)=>r.book+"."+r.chapter+"."+(r.verse+i));
  if(ids.some(x=>!indexedVerse(x)))return null;
  out.push(...ids);
  rest=rest.slice(consumed.length).trim();
  if(rest){if(!/^[,;]/.test(rest))return null;rest=rest.slice(1).trim();if(!rest)return null}
  if(out.length>100)return null;
 }
 return out;
}
export function explicitPatristicReferences(text:string){
 const refs=new Set<string>(),unresolved:string[]=[];
 for(const m of text.matchAll(/\(([^()]{1,140})\)/gu)){
  const raw=m[1].normalize("NFKC").trim();
  if(!/^(?:[1-3]\s*)?[А-Яа-яЁё]{1,25}\.?\s*\d{1,3}\s*[,.:]\s*\d{1,3}/u.test(raw))continue;
  const ids=citationSequence(raw);
  if(!ids){unresolved.push(raw);continue}
  ids.forEach(x=>refs.add(x));
 }
 return {references:[...refs],unresolved};
}
/** Lectionary headings may span chapters. Resolve complete groups, retain malformed groups verbatim. */
export function readingReferences(heading:string){
 const refs=new Set<string>(),unresolved:string[]=[];
 if(!heading)return {references:[],unresolved};
 const body=heading.normalize("NFKC").trim().replace(/^\(/,"").replace(/\)\.?$/,"");
 for(const group of body.split(";")){
  const raw=group.trim();if(!raw)continue;
  const ordinary=citationSequence(raw);
  if(ordinary){ordinary.forEach(x=>refs.add(x));continue}
  const cross=raw.match(/^((?:[1-3]\s*)?[А-Яа-яЁё]{1,25})\.?\s*(\d{1,3})\s*[:,.]\s*(\d{1,3})\s*[-–—]\s*(\d{1,3})\s*[:,.]\s*(\d{1,3})$/u);
  const a=cross&&parseReference(cross[1]+" "+cross[2]+":"+cross[3]),b=cross&&parseReference(cross[1]+" "+cross[4]+":"+cross[5]);
  if(!a||!b||a.book!==b.book||b.chapter<=a.chapter||b.chapter-a.chapter>3||!indexedVerse(a.osis)||!indexedVerse(b.osis)){unresolved.push(raw);continue}
  const found=[];for(let ch=a.chapter;ch<=b.chapter;ch++)for(const v of indexedChapter(a.book,ch))if((ch>a.chapter||v.number>=a.verse)&&(ch<b.chapter||v.number<=b.verse))found.push(v.osis);
  if(!found.length||found.length>150){unresolved.push(raw);continue}found.forEach(x=>refs.add(x));
 }
 return {references:[...refs],unresolved};
}
type Paragraph={readingReferences:string[];section:Section;index:number;start:number;end:number;text:string;references:string[];unresolved:string[];words:Map<string,number>;length:number;title:Set<string>};
let cache:Paragraph[]|undefined;
function tokens(s:string){return normalizeSearchText(s).split(" ").filter(t=>t.length>=2).map(stem)}
function paragraphs(){
 if(cache)return cache;
 const out:Paragraph[]=[];
 for(const s of sections){
  if(!allowed(s))throw Error("patristic_rights_or_integrity");
  const readings=readingReferences(s.readingHeading).references;
  let start=0;
  for(const [index,text] of s.text.split("\n\n").entries()){
   const end=start+text.length,words=new Map<string,number>(),ts=tokens(text);
   for(const t of ts)words.set(t,(words.get(t)??0)+1);
   out.push({section:s,index,start,end,text,readingReferences:readings,...explicitPatristicReferences(text),words,length:ts.length,title:new Set(tokens(s.locator))});
   start=end+2;
  }
 }
 return cache=out;
}
export function patristicTextStats(workPrefix?:string){
 const ps=paragraphs().filter(p=>!workPrefix||p.section.id.startsWith(workPrefix)),refs=ps.flatMap(p=>p.references);
 const ss=sections.filter(s=>!workPrefix||s.id.startsWith(workPrefix));
 return {sections:ss.length,paragraphs:ps.length,characters:ss.reduce((n,s)=>n+s.text.length,0),paragraphReferenceLinks:refs.length,distinctReferences:new Set(refs).size,unresolvedCitationOccurrences:ps.reduce((n,p)=>n+p.unresolved.length,0)};
}
export function patristicReadingRegistry(){return sections.filter(s=>s.readingHeading).map(s=>({sectionId:s.id,heading:s.readingHeading,...readingReferences(s.readingHeading)}))}
export function patristicCitationRegistry(){
 return paragraphs().map(p=>({sectionId:p.section.id,paragraph:p.index+1,references:p.references,unresolved:p.unresolved})).filter(p=>p.references.length||p.unresolved.length);
}

export function patristicSection(id:string){
 const s=sections.find(x=>x.id===id);
 return s&&allowed(s)?{...s,summary:patristicSectionSummary(s.id),reviewStatus:"DRAFT" as const}:null;
}
type DailyLink={section:Section;citations:Map<string,number[]>;readings:Set<string>};
let dailyByVerse:Map<string,DailyLink[]>|undefined;
function dailyLookup(){
 if(dailyByVerse)return dailyByVerse;
 const bySection=new Map<string,DailyLink>();
 for(const p of paragraphs()){
  if(!p.section.id.startsWith("feofan1881-"))continue;
  let link=bySection.get(p.section.id);
  if(!link){link={section:p.section,citations:new Map(),readings:new Set(p.readingReferences)};bySection.set(p.section.id,link)}
  for(const ref of p.references)link.citations.set(ref,[...link.citations.get(ref)??[],p.index+1]);
 }
 const index=new Map<string,DailyLink[]>();
 for(const link of bySection.values())for(const ref of new Set([...link.citations.keys(),...link.readings]))index.set(ref,[...index.get(ref)??[],link]);
 return dailyByVerse=index;
}
/** Direct address lookup: whole daily reflections, no lexical or embedding ranking. */
export function directFeofanReadings(refs:readonly string[],limit=6){
 const wanted=[...new Set(refs)].filter(r=>!!indexedVerse(r)).slice(0,50);
 const index=dailyLookup(),found=new Map<string,DailyLink>();
 for(const ref of wanted)for(const link of index.get(ref)??[])found.set(link.section.id,link);
 const matches=[...found.values()].map(l=>{
  const cited=wanted.filter(r=>l.citations.has(r)),reading=wanted.filter(r=>l.readings.has(r));
  const s=l.section;
  return {id:s.id,author:s.author,work:s.work,edition:s.edition,url:s.url,locator:s.locator,text:s.text,summary:patristicSectionSummary(s.id),checksum:s.sha256,matchedReferences:cited,matchedReadings:reading,citationParagraphs:[...new Set(cited.flatMap(r=>l.citations.get(r)??[]))].sort((a,b)=>a-b),relation:cited.length?"CITES" as const:"READING_CONTEXT" as const,mode:"DIRECT_ADDRESS" as const,reviewStatus:"DRAFT" as const,rights:"PUBLIC_DOMAIN" as const};
 }).sort((a,b)=>Number(b.matchedReferences.length>0)-Number(a.matchedReferences.length>0)||wanted.findIndex(r=>a.matchedReferences.includes(r)||a.matchedReadings.includes(r))-wanted.findIndex(r=>b.matchedReferences.includes(r)||b.matchedReadings.includes(r))||a.id.localeCompare(b.id));
 return {mode:"DIRECT_ADDRESS" as const,requested:wanted,covered:wanted.filter(r=>index.has(r)),uncovered:wanted.filter(r=>!index.has(r)),totalSections:matches.length,sections:matches.slice(0,Math.min(20,Math.max(1,limit)))};
}
export function lookupFeofanForQuery(query:string,refs:readonly string[],limit=6){
 const r=parseReference(query);
 const explicit=r?Array.from({length:r.endVerse-r.verse+1},(_,i)=>r.book+"."+r.chapter+"."+(r.verse+i)):null;
 return directFeofanReadings(explicit??refs.slice(0,12),limit);
}
export type DirectFeofanReading=ReturnType<typeof directFeofanReadings>["sections"][number];
export function directFeofanEvidence(rows:readonly DirectFeofanReading[]):Evidence[]{
 return rows.flatMap(r=>{
  const s=sections.find(s=>s.id===r.id&&s.id.startsWith("feofan1881-"));
  if(!s||!allowed(s)||r.text!==s.text||r.checksum!==s.sha256)return [];
  return [{id:"patristic:"+s.id+":full",kind:"SOURCE_FRAGMENT" as const,text:s.text,truncated:false,source:s.work,url:s.url,locator:s.locator,attribution:s.author,sourceAuthority:"PATRISTIC" as const,edition:s.edition,language:"ru",checksum:s.sha256,licenseUrl:"https://creativecommons.org/publicdomain/mark/1.0/",rightsEvidence:grantById.get(s.id)!.evidenceUrl,modelEligible:true}];
 });
}
/** Historical source candidates, not an assertion that a citation is an interpretation. */
export function searchPatristicTexts(query:string,refs:readonly string[]=[],limit=4){
 const q=prepareSearchQuery(query);if(!q)return [];
 const ps=paragraphs(),terms=[...new Set(q.terms.map(stem))],avg=ps.reduce((n,p)=>n+p.length,0)/ps.length;
 const explicit=q.reference?Array.from({length:q.reference.endVerse-q.reference.verse+1},(_,i)=>q.reference!.book+"."+q.reference!.chapter+"."+(q.reference!.verse+i)):null;
 const wanted=new Set(explicit??refs.slice(0,12));
 const idf=new Map(terms.map(t=>[t,Math.log(1+(ps.length-ps.filter(p=>p.words.has(t)).length+.5)/(ps.filter(p=>p.words.has(t)).length+.5))]));
 const ranked=ps.flatMap(p=>{
  const matched=p.references.filter(r=>wanted.has(r));
  const matchedReadings=p.readingReferences.filter(r=>wanted.has(r));
  if(explicit&&!matched.length&&!matchedReadings.length)return [];
  const hits=terms.filter(t=>p.words.has(t)||p.title.has(t));
  if(!matched.length&&!matchedReadings.length&&hits.length<Math.min(2,terms.length))return [];
  if(!matched.length&&!matchedReadings.length&&!hits.length)return [];
  let lexical=0;
  for(const t of terms){
   const f=p.words.get(t)??0;
   lexical+=(idf.get(t)??0)*(f*2.2/(f+1.2*(.25+.75*p.length/avg))+(p.title.has(t)?.8:0));
  }
  return [{p,matched,matchedReadings,score:lexical+Math.min(3,matched.length)*(explicit?5:1.2)+Math.min(3,matchedReadings.length)*(explicit?2:0.4)}];
 }).sort((a,b)=>b.score-a.score||a.p.section.id.localeCompare(b.p.section.id)||a.p.index-b.p.index);
 const seen=new Set<string>(),out=[];
 let chars=0;
 for(const {p,matched,matchedReadings,score} of ranked){
  if(seen.has(p.section.id)||chars+p.text.length>12000)continue;
  seen.add(p.section.id);chars+=p.text.length;
  out.push({id:p.section.id+":p"+(p.index+1),parent:p.section.id,paragraph:p.index+1,start:p.start,end:p.end,text:p.text,checksum:sha(p.text),author:p.section.author,work:p.section.work,edition:p.section.edition,url:p.section.url,locator:p.section.locator+"; абзац "+(p.index+1),summary:patristicSectionSummary(p.section.id),references:p.references,matchedReferences:matched,readingReferences:p.readingReferences,matchedReadings,relation:matched.length?"CITES" as const:matchedReadings.length?"READING_CONTEXT" as const:"THEMATIC_CANDIDATE" as const,score,reviewStatus:"DRAFT" as const,rights:"PUBLIC_DOMAIN" as const});
  if(out.length>=Math.min(6,Math.max(1,limit)))break;
 }
 return out;
}

export type PatristicTextCandidate=ReturnType<typeof searchPatristicTexts>[number];
export function patristicDraftEvidence(rows:readonly PatristicTextCandidate[]):Evidence[]{
 return rows.flatMap(r=>{
  const p=paragraphs().find(p=>p.section.id===r.parent&&p.index+1===r.paragraph);
  if(!p||!allowed(p.section)||p.start!==r.start||p.end!==r.end||p.text!==r.text||sha(p.text)!==r.checksum)return [];
  return [{id:"patristic:"+r.id,kind:"SOURCE_FRAGMENT" as const,text:p.text,truncated:false,source:p.section.work,url:p.section.url,locator:p.section.locator+"; абзац "+(p.index+1),attribution:p.section.author,sourceAuthority:"PATRISTIC" as const,edition:p.section.edition,language:"ru",checksum:sha(p.text),licenseUrl:"https://creativecommons.org/publicdomain/mark/1.0/",rightsEvidence:grantById.get(p.section.id)!.evidenceUrl,modelEligible:true}];
 });
}

/** Keep the direct full-text layer independent from thematic supplements. */
export function patristicResearch(query:string,refs:readonly string[],limit=4){
 const directFeofan=lookupFeofanForQuery(query,refs,limit);
 const seen=new Set(directFeofan.sections.map(s=>s.id));
 const patristicTexts=searchPatristicTexts(query,refs,Math.min(6,limit+2)).filter(r=>!seen.has(r.parent)).slice(0,limit);
 return {directFeofan,patristicTexts};
}
