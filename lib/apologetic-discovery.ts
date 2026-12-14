import corpus from "../fixtures/apologetics/disputed-passages-v1.json";
import {explicitReferences} from "./research-context";
import {normalizeSearchText} from "./search-query";
import {stem} from "./scripture-lexicon";
const stop=new Set(["почему","зачем","можно","разве","если","значит","когда","какой","только","которые","который","говорит","человек"]);
function words(s:string){return [...new Set(normalizeSearchText(s).split(" ").filter(t=>t.length>=4&&!stop.has(t)).map(stem))];}
export function discoverApologetics(query:string,limit=5){
 if(!query.trim()||query.length>300)return [];
 const refs=explicitReferences(query),terms=words(query);
 return corpus.cases.map(c=>{
  const q=words(c.question+" "+c.topic),other=words(c.claim),exact=refs.filter(r=>c.disputedReferences.includes(r)).length;
  const overlap=terms.filter(t=>q.includes(t)).length,secondary=terms.filter(t=>other.includes(t)).length;
  return {c,score:exact*100+overlap*4+secondary,accepted:exact>0||overlap>=2||(overlap===1&&terms.length===1)};
 }).filter(x=>x.accepted).sort((a,b)=>b.score-a.score||a.c.id.localeCompare(b.c.id)).slice(0,Math.max(1,Math.min(10,Math.floor(limit)||5))).map(({c,score})=>({id:c.id,topic:c.topic,question:c.question,sourceRole:c.sourceRole,claimSource:c.claimSource,orthodoxSource:c.orthodoxSource,orthodoxLocator:c.orthodoxLocator,disputedReferences:c.disputedReferences,contextReferences:c.contextReferences,reviewStatus:"DRAFT" as const,mode:"NAVIGATION_ONLY" as const,score}));
}
