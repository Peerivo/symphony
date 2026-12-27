import {assemblePublicResult,publicSearch,type PublicResult} from "./public-search";
import {indexedVerse} from "./scripture-index";
import {compileResearchContext,explicitReferences} from "./research-context";
import {normalizeSearchText,prepareSearchQuery} from "./search-query";
import {quranEdition} from "./quran";
import {comparativeContext} from "./interreligious";
import {dialoguePlan,safetySignal,notesFor} from "./dialogue-topics";
import {mergeSemantic,readRanking,validRanking} from "./semantic-search";
import {editorialSuggestion} from "./known-answers";

export type DialogueInfo={
 plan?:NonNullable<ReturnType<typeof dialoguePlan>>;
 safety?:boolean;
 comparative?:ReturnType<typeof comparativeContext>;
 edition?:typeof quranEdition;
 inherited?:string[];
 directNotes?:ReturnType<typeof notesFor>;
 facets?:string[];
};
export type DialogueResult=PublicResult&DialogueInfo;
const ids=(r:PublicResult)=>r.scripture.flatMap(v=>v.osis?[v.osis]:[]);

// Only candidate references may flow from the private queue. One E5 cluster
// is one signal, even if it contains multiple versions of the same question.
export function rerank(base:PublicResult,raw:unknown):PublicResult {
 if(!validRanking(raw)||base.answer||base.focus||base.mode==="REFERENCE"||
    base.retrievalStatus==="EXACT_QUOTE"||explicitReferences(base.query).length)return base;
 const old=mergeSemantic(base,raw);
 if(old.semantic==="ARCHIVE"||old.status==="NO_MATCH"||old.choices.length||old.relatedQuestion||
   raw.questions.some(h=>!h.editorial&&h.score>=.915&&h.refs.length))return old;
 const local=ids(base),prior=ids(old);
 const byQuestion=new Map<string,number>(),seen=new Set<string>();
 for(const h of raw.questions){
  if(h.score<.86)continue;
  const refs=h.editorial?editorialSuggestion(h.editorial)?.references:h.refs;
  if(!refs?.length)continue;
  const key=h.editorial??[...refs].sort().join(",");
  if(seen.has(key))continue;
  seen.add(key);
  for(const [i,r] of [...new Set(refs)].entries()){
   if(indexedVerse(r))byQuestion.set(r,(byQuestion.get(r)??0)+(h.score-.8)/(1+i*.25));
  }
 }
 const e5=raw.contextual.filter(([,score])=>score>=.82).map(([id])=>id);
 const navec=raw.verses.filter(([,score])=>score>=.64).map(([id])=>id);
 const nearby=(a:string,b:string)=>{
  const x=indexedVerse(a),y=indexedVerse(b);
  return x&&y&&x.book===y.book&&x.chapter===y.chapter&&Math.abs(x.number-y.number)<=2;
 };
 const support=(ref:string)=>[local,e5,navec].filter(list=>list.includes(ref)).length;
 const candidates=[...byQuestion.keys()].filter(r=>support(r)>0||local.some(v=>nearby(r,v))||e5.slice(0,3).some(v=>nearby(r,v)));
 if(!candidates.length)return old;
 const score=(r:string)=> (byQuestion.get(r)??0)*8 + support(r)*.4+
   (prior.includes(r)?1/(1+prior.indexOf(r)*.35):0);
 // One cluster gets at most one new slot in the first five. Other
 // corroborated candidates remain accessible after the protected window.
 const ranked=candidates.sort((a,b)=>score(b)-score(a));
 const promoted=ranked.slice(0,1);
 const refs=[...new Set([...prior.slice(0,1),...promoted,...prior.slice(0,5),...ranked,...prior])].slice(0,12);
 if(refs.join()===prior.join())return old;
 return {...assemblePublicResult(base.query,refs,{summaryQueries:[base.query],semanticSections:old.vectorReadings.map(r=>r.id)}),semantic:"VECTOR"};
}

export function prepareDialogue(query:string,previous:string[]=[]):DialogueResult|null{
 const q=query.trim();
 if(!q||q.length>300)return null;
 if(safetySignal(q))return {...assemblePublicResult(q,[],{addressOnly:true}),safety:true};
 const comparative=comparativeContext(q);
 if(comparative)return {...assemblePublicResult(q,[],{addressOnly:true}),comparative,edition:comparative.original?quranEdition:undefined};
 const follow=normalizeSearchText(q);
 if(previous.length&&/^(?:а )?(?:если (?:он |бог )?не (?:отвечает|слышит)|если (?:моя )?молитва не услышана)$/.test(follow)&&previous.includes("Matt.6.8")){
  const next=prepareDialogue("Почему Бог не отвечает на молитву?");
  if(next?.answer)return {...next,query:q,inherited:previous,answer:{...next.answer,question:q}};
 }
 if(previous.length&&/^(?:а )?(?:покажи |какой )?контекст(?: главы| стиха)?$/.test(follow)){
  const [book,ch,n]=previous[0].split(".");
  const refs=Array.from({length:5},(_,i)=>book+"."+ch+"."+(Number(n)+i-2)).filter(r=>indexedVerse(r));
  if(refs.length)return {...assemblePublicResult(q,refs,{addressOnly:true}),inherited:previous};
 }
 const inherited=compileResearchContext(q,{previousReferences:previous,purpose:"auto"});
 if(inherited.usedHistory){
  const refs=inherited.references.filter(r=>indexedVerse(r));
  if(refs.length)return {...assemblePublicResult(q,refs,{addressOnly:true}),inherited:refs,directNotes:notesFor(refs)};
 }
 const base=publicSearch(q);
 if(base?.mode==="REFERENCE")return {...base,directNotes:notesFor(ids(base))};
 if(!base||base.retrievalStatus==="EXACT_QUOTE"||base.focus||explicitReferences(q).length)return base;
 if(base.answer)return {...base,directNotes:notesFor(ids(base))};
 const plan=dialoguePlan(q);
 if(plan){
  const result=assemblePublicResult(q,plan.refs,{summaryQueries:[q]});
  return {...result,plan,answer:{status:"EDITORIAL_DRAFT",question:q,text:plan.sections.map(s=>s.text).join("\n\n")}};
 }
 const parts=q.split(/[?;!]+|,?\s+(?:и|но|а)\s+(?=(?:как|зачем|почему|можно|что)\s)/iu)
  .map(p=>p.trim()).filter(p=>prepareSearchQuery(p));
 if(parts.length<2||parts.length>3)return base;
 const lists=parts.map(p=>publicSearch(p)).map(r=>r?ids(r):[]);
 const refs=[...new Set(Array.from({length:5},(_,i)=>lists.flatMap(list=>list[i]?[list[i]]:[])).flat())].slice(0,12);
 return {...assemblePublicResult(q,refs,{summaryQueries:parts}),facets:parts};
}
export function shouldRank(base:DialogueResult){
 return !base.safety&&!base.comparative&&!base.inherited&&!base.facets&&!base.answer&&!base.focus&&
 base.mode!=="REFERENCE"&&base.retrievalStatus!=="EXACT_QUOTE"&&!explicitReferences(base.query).length;
}
export async function dialogueSearch(query:string,previous:string[]=[],env:Record<string,string|undefined>=process.env,fetcher:typeof fetch=fetch):Promise<DialogueResult|null>{
 const base=prepareDialogue(query,previous);
 if(!base||!shouldRank(base)||env.SYMPHONY_LOCAL_VECTORS!=="true")return base;
 return rerank(base,await readRanking(base.query,fetcher));
}
