import {editorialSuggestion} from "./known-answers";
import {indexedVerse} from "./scripture-index";
import {fuseReferences,explicitReferences} from "./research-context";
import {publicSearch,assemblePublicResult,type PublicResult} from "./public-search";

type Hit=[string,number];
type Suggestion={editorial:string|null;score:number;refs:string[];exact:boolean};
type Ranking={verses:Hit[];contextual:Hit[];fathers:Hit[];questions:Suggestion[]};
const score=(x:unknown)=>typeof x==="number"&&Number.isFinite(x)&&x>=-1.00001&&x<=1.00001;
const id=(x:unknown)=>typeof x==="string"&&x.length<64;
export function validRanking(x:unknown):x is Ranking{
 if(!x||typeof x!=="object")return false;
 const r=x as Ranking;
 return [r.verses,r.fathers,r.contextual].every(list=>Array.isArray(list)&&list.length<=12&&
   list.every(h=>Array.isArray(h)&&h.length===2&&id(h[0])&&score(h[1])))&&
   Array.isArray(r.questions)&&r.questions.length<=5&&r.questions.every(h=>h&&score(h.score)&&typeof h.exact==="boolean"&&
    (h.editorial===null||id(h.editorial))&&Array.isArray(h.refs)&&h.refs.length<=6&&h.refs.every(id));
}
function minor(q:string){
 return /подрост|несовершеннолет|до\s+(?:18|восемнадцат|совершеннолет)|(?:^|\D)1[0-7]\s*(?:лет|год)|школьник|малолет/i.test(q.toLowerCase());
}
const drink=(q:string)=>/алкогол|спиртн|пив[оау]|выпи[вт]|(?:^|[^а-я])вин(?:о|а|у|ом)(?:$|[^а-я])|пьян|напива/u.test(q.toLowerCase());
const intentGroups=[
 /обид|простит|прощ|простить/, /осужд|судить других/, /завист|завид/, /тревог|тревож|беспоко|боюсь|боишься|страх/,
 /гнев|злост|злюсь|раздраж|вспыльч/, /враг|недруг/, /молит|молиться/, /псалтир|псалтыр/
];
function affinity(a:string,b:string){
 return intentGroups.some(re=>re.test(a.toLowerCase())&&re.test(b.toLowerCase()));
}
function compatible(q:string,candidate:string){
 if(minor(q)!==minor(candidate))return false;
 if(/осужд/.test(candidate.toLowerCase())&&/обид/.test(q.toLowerCase())&&!/осужд|суди/.test(q.toLowerCase()))return false;
 if(minor(candidate)&&drink(candidate)&&!drink(q))return false;
 return true;
}

export function mergeSemantic(base:PublicResult,raw:unknown):PublicResult{
 if(!validRanking(raw)||base.answer||base.mode==="REFERENCE"||base.retrievalStatus==="EXACT_QUOTE"||base.focus)return base;
 const q=base.query;
 const local=base.scripture.flatMap(v=>v.osis?[v.osis]:[]);
 const refs=(hits:Hit[],min:number)=>hits.filter(([ref,s])=>s>=min&&!!indexedVerse(ref)).slice(0,5).map(h=>h[0]);
 const dense=refs(raw.verses,.64);
 const contextual=refs(raw.contextual,.82);
 // Transactional queries sometimes match a single word about money in the lexical index.
 if(/^(?:где (?:купить|заказать)|сколько стоит|цена на|купить )/u.test(q.toLowerCase())&&
   !base.relatedQuestion&&!base.choices.length&&!base.directFeofan.length&&!dense.length&&
   !/библ|писани|евангел|храм|церк|молит|исус|свят|грех|бог|притч|серебр|талант|динар/u.test(q.toLowerCase())&&
   !raw.questions.some(h=>h.exact||h.score>.87)&&!contextual.length)return assemblePublicResult(q,[],{addressOnly:true});
 const weakDomain=!local.length&&!dense.length&&!raw.contextual.some(([,s])=>s>=.885)&&!raw.questions.some(h=>h.exact||h.score>.87);
 if(weakDomain)return base;
 const proposals=raw.questions.flatMap(hit=>{
   if(!hit.editorial)return [];
   const card=editorialSuggestion(hit.editorial);
   if(!card||!compatible(q,card.question))return [];
   const scoped=minor(q)&&drink(q)&&minor(card.question)&&drink(card.question);
   const threshold=scoped ? .86 : affinity(q,card.question) ? .88 : .925;
   if(hit.score<threshold)return [];
   return [card];
 });
 const choice=base.choices.length?undefined:proposals[0];
 const confirmed=base.choices.length===1?editorialSuggestion(base.choices[0].id):null;
 const archived=raw.questions.find(h=>!h.editorial&&h.exact)??raw.questions.find(h=>!h.editorial&&h.score>=.915);
 // The private corpus contributes only citation addresses from validated statements.
 // Neither a vector match nor an exact public heading authorizes publishing a draft.
 const cited=archived?.refs.filter(ref=>!!indexedVerse(ref))??[];
 const anchors=archived?.exact?cited:confirmed?.references??choice?.references??cited;
 const hasSignal=anchors.length||local.length||dense.length||contextual.length;
 if(!hasSignal)return base;
 const ranked=fuseReferences([local,anchors,contextual,dense,cited===anchors?[]:cited],12);
 // E5 and Navec scores are not probabilities. A second source must support
 // additional results when a known question already supplies trusted addresses.
 const strong=new Set(refs(raw.contextual,.885));
 const supported=(ref:string)=>[local,dense,contextual,cited].filter(list=>list.includes(ref)).length>=2;
 const additions=ranked.filter(ref=>supported(ref)||(!anchors.length&&(local.includes(ref)||strong.has(ref))));
 const ordered=[...new Set([...anchors,...additions])].slice(0,12);
 if(!ordered.length)return base;
 const extra=raw.fathers.filter(([k,s])=>/^feofan(?:1863|1881)-\d+$/.test(k)&&s>=.61).map(([k])=>k);
 if(!extra.length&&!choice&&!confirmed&&!cited.length&&!dense.length&&!contextual.length)return base;
 const out=assemblePublicResult(q,ordered,{summaryQueries:[q],semanticSections:extra});
 return {...out,choices:base.choices,relatedQuestion:choice?{id:choice.id,question:choice.question}:base.relatedQuestion,
   semantic:archived?.exact&&cited.length?"ARCHIVE" as const:"VECTOR" as const};
}

export async function semanticPublicSearch(query:string,env:Record<string,string|undefined>=process.env,fetcher:typeof fetch=fetch){
 const base=publicSearch(query);
 if(env.SYMPHONY_LOCAL_VECTORS!=="true"||!base||base.answer||base.focus||
   base.mode==="REFERENCE"||base.retrievalStatus==="EXACT_QUOTE"||explicitReferences(query).length||
   (query.match(/\?/g)?.length??0)>1)return base;
 return mergeSemantic(base,await readRanking(base.query,fetcher));
}

export async function readRanking(query:string,fetcher:typeof fetch=fetch):Promise<unknown>{
 try{
  const res=await fetcher("http://127.0.0.1:3567/rank",{method:"POST",headers:{"content-type":"application/json"},
    body:JSON.stringify({q:query}),signal:AbortSignal.timeout(1800),redirect:"error",cache:"no-store"});
  if(!res.ok)return null;
  return await res.json();
 }catch{return null}
}
