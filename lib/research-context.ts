import {stem} from "./scripture-lexicon";
import {normalizeSearchText,parseReference} from "./search-query";
import {scriptureTopics} from "./scripture-topics";
import {externalCommentaryForVerse} from "./external-commentary";
import {parseComparativeReference} from "./interreligious";
export const purposes=["auto","exegesis","comparison","practical","reference"] as const;
export type ResearchPurpose=typeof purposes[number];
export type ResearchContext={purpose:ResearchPurpose;previousReferences:string[]};
export function readResearchContext(raw:unknown):ResearchContext|null{
 if(raw===undefined)return {purpose:"auto",previousReferences:[]};
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
 const x=raw as Record<string,unknown>;
 if(Object.keys(x).some(k=>!["purpose","previousReferences"].includes(k)))return null;
 if(!purposes.includes(x.purpose as ResearchPurpose)||!Array.isArray(x.previousReferences)||x.previousReferences.length>5||!x.previousReferences.every(r=>typeof r==="string"&&!!externalCommentaryForVerse(r)))return null;
 return {purpose:x.purpose as ResearchPurpose,previousReferences:[...new Set(x.previousReferences as string[])]};
}
export function explicitReferences(query:string){
 const whole=parseReference(query);
 const matches=whole?[whole]:[...query.matchAll(/(?:[1-3]\s*)?[\p{L}]{1,30}\.?\s*\d{1,3}\s*[:.]\s*\d{1,3}(?:\s*[-–—]\s*\d{1,3})?/gu)].flatMap(m=>{const r=parseReference(m[0]);return r?[r]:[]});
 return [...new Set(matches.flatMap(r=>Array.from({length:Math.min(5,r.endVerse-r.verse+1)},(_,i)=>r.book+"."+r.chapter+"."+(r.verse+i))))].slice(0,12);
}
export function topicMatches(query:string){
 const words=normalizeSearchText(query).split(" ");
 const phrase=words.join(" ");
 const match=(t:string)=>words.some(w=>w===t||(t.length>=5&&w.length>=5&&stem(w)===stem(t))||(t.length>=6&&w.length>=6&&w.slice(0,5)===t.slice(0,5)));
 return scriptureTopics.map(topic=>{
  const score=Math.max(0,...topic.terms.map(term=>{
   const normalized=normalizeSearchText(term),tokens=normalized.split(" ");
   if((" "+phrase+" ").includes(" "+normalized+" "))return 4+tokens.length;
   return tokens.length>1&&tokens.every(match)?tokens.length+1:tokens.length===1&&match(tokens[0])?2:0;
  }));
  return {topic,score};
 }).filter(x=>x.score>=2).sort((a,b)=>b.score-a.score).slice(0,3);
}
/** Context is explicit session navigation, never a personal/religious profile. */
export function compileResearchContext(query:string,context:ResearchContext){
 const comparative=!!parseComparativeReference(query);
 const explicit=comparative?[]:explicitReferences(query);
 const topics=comparative||explicit.length?[]:topicMatches(query);
 const followup=!comparative&&!explicit.length&&!topics.length&&/^(?:а )?(?:почему|зачем|как это|что это|что это значит|что значит|что это означает|дальше|и что|что об этом|толкования|что говорят отцы|что говорят святые отцы|как это понимать|почему именно так)$/iu.test(normalizeSearchText(query));
 const inherited=followup?context.previousReferences:[];
 const refs=[...new Set([...explicit,...topics.flatMap(t=>t.topic.refs),...inherited])].slice(0,12);
 const purpose=context.purpose!=="auto"?context.purpose:/сравн|различи|возражен/iu.test(query)?"comparison":/что делать|как поступ|как научиться|как бороться/iu.test(query)?"practical":parseReference(query)?"reference":"exegesis";
 return {purpose,purposeSource:context.purpose==="auto"?"QUERY_HINT":"USER_SELECTED",topics:topics.map(t=>({id:t.topic.id,label:t.topic.label,score:t.score})),references:refs,explicitReferences:explicit,usedHistory:inherited.length>0,scope:comparative?"COMPARATIVE_REFERENCE":"SCRIPTURE",needsClarification:!comparative&&!refs.length};
}
export function fuseReferences(lists:readonly (readonly string[])[],limit=12){
 const scores=new Map<string,number>();
 for(const list of lists)for(const [i,id] of [...new Set(list)].entries())if(externalCommentaryForVerse(id))scores.set(id,(scores.get(id)??0)+1/(60+i+1));
 return [...scores].sort((a,b)=>b[1]-a[1]).slice(0,limit).map(x=>x[0]);
}
