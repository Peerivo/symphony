import {readFileSync} from "node:fs";
import {searchIndex,indexedVerse} from "../lib/scripture-index";
import {compileResearchContext,fuseReferences} from "../lib/research-context";
import {retrieveScripture} from "../lib/concept-retrieval";
type Case={query:string;expected:string[]};
const fresh={purpose:"auto" as const,previousReferences:[]};
export function evaluate(cases:Case[]){
 const rows=cases.map(({query,expected})=>{
  const plan=compileResearchContext(query,fresh),index=searchIndex(query).map(v=>v.osis);
  const old=plan.explicitReferences.length?plan.explicitReferences:[...new Set([...(plan.topics.length?plan.references.slice(0,1):[]),...fuseReferences([plan.references,index])])].slice(0,12);
  const next=retrieveScripture(query).references;
  const rank=(ids:readonly string[])=>ids.slice(0,5).findIndex(id=>expected.includes(id))+1;
  return {query,expected,old:rank(old),next:rank(next),top:next.slice(0,5)};
 });
 const stats=(key:"old"|"next")=>({hitsAt5:rows.filter(r=>r[key]>0).length,hitsAt1:rows.filter(r=>r[key]===1).length,mrrAt5:rows.reduce((s,r)=>s+(r[key]?1/r[key]:0),0)/rows.length});
 return {count:rows.length,baseline:stats("old"),hybrid:stats("next"),rows};
}
const cases=JSON.parse(readFileSync(process.argv[2]??"fixtures/evaluation/concept-queries-v1.json","utf8")) as Case[];
if(cases.some(c=>!c.expected.length||c.expected.some(r=>!indexedVerse(r))))throw Error("invalid expected reference");
console.log(JSON.stringify(evaluate(cases),null,2));
