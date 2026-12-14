import {readFileSync} from "node:fs";
import {scriptureSkill,readSkillInput} from "../lib/scripture-skill";
import {indexedVerse} from "../lib/scripture-index";
type Row={id:string;query:string;expected:string[];chatgpt:string[]};
async function main(){
 const sample=JSON.parse(readFileSync("experiments/results/chat-reference-comparison-20261214.json","utf8"));
 const rows=[];
 for(const r of sample.rows as Row[]){
  if(r.chatgpt.some(x=>!indexedVerse(x)))throw Error("bad proposed reference");
  const input=readSkillInput({query:r.query,searchExpansion:{queries:[],references:r.chatgpt.slice(0,6)},maxBytes:10000});
  if(!input)throw Error("bad model hints");
  const pack=await scriptureSkill(input);
  const hits=r.expected.filter(x=>pack.references.slice(0,10).includes(x));
  const evidenceMatches=pack.evidence.every(e=>indexedVerse(e.osis!)?.text===e.text);
  if(!evidenceMatches)throw Error("unverified text");
  rows.push({id:r.id,query:r.query,expected:r.expected,refs:pack.references.slice(0,10),hit:!!hits.length,recall:hits.length/r.expected.length,verifiedEvidence:pack.evidence.length});
 }
 console.log(JSON.stringify({version:1,method:"Current chat authored at most 6 OSIS hypotheses per query; actual offline skill retrieves checked edition; same diagnostic 8 rows, not independent evaluation",hits:rows.filter(r=>r.hit).length,recall:rows.reduce((n,r)=>n+r.recall,0)/rows.length,rows},null,2));
}
main().catch(e=>{console.error(e);process.exitCode=1});
