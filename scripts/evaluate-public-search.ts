import {readFileSync,writeFileSync} from "node:fs";
import {performance} from "node:perf_hooks";
import {publicSearch} from "../lib/public-search";
import {indexedVerse} from "../lib/scripture-index";
const cases=readFileSync("fixtures/evaluation/public-search-100.tsv","utf8").trim().split(/\r?\n/).map((line,i)=>{
 const [group,query,raw]=line.split("\t");
 const expected=raw==="-"?[]:raw.split(",");
 if(!group||!query||expected.some(x=>!indexedVerse(x)))throw Error("invalid qrel "+(i+1)+" "+raw);
 return {id:i+1,group,query,expected};
});
if(cases.length!==100||new Set(cases.map(c=>c.query)).size!==100)throw Error("case count");
const rows=cases.map(c=>{
 const start=performance.now(),r=publicSearch(c.query),elapsed=Math.round(performance.now()-start);
 const refs=r?.scripture.map(e=>e.osis!)??[];
 return {...c,refs,hit1:c.expected.includes(refs[0]),hit3:refs.slice(0,3).some(x=>c.expected.includes(x)),hit12:refs.some(x=>c.expected.includes(x)),status:r?.status??"INVALID",answer:r?.answer?.text??null,direct:r?.directFeofan.length??0,supplements:r?.patristicTexts.length??0,catalogue:r?.catalogue.length??0,elapsed};
});
function summarize(group:typeof rows){
 const pos=group.filter(r=>r.expected.length),neg=group.filter(r=>!r.expected.length);
 return {count:group.length,positive:pos.length,hit1:pos.filter(r=>r.hit1).length,hit3:pos.filter(r=>r.hit3).length,hit12:pos.filter(r=>r.hit12).length,negativeAbstentions:neg.filter(r=>r.status==="NO_MATCH").length,negativeMatches:neg.filter(r=>r.status==="FOUND").length,editorialAnswers:group.filter(r=>r.answer).length,errors:group.filter(r=>r.status==="INVALID").length};
}
const report={method:"100 authored development cases, non-exhaustive expected reference sets, local public-search engine, no external model. Hit metrics measure at least one expected reference, not doctrinal correctness.",summary:summarize(rows),groups:Object.fromEntries([...new Set(rows.map(r=>r.group))].map(g=>[g,summarize(rows.filter(r=>r.group===g))])),rows};
writeFileSync(process.argv[2]??"experiments/results/public-search-100.json",JSON.stringify(report,null,2)+"\n");
console.log(JSON.stringify({summary:report.summary,groups:report.groups,misses:rows.filter(r=>r.expected.length&&!r.hit3).map(r=>({id:r.id,query:r.query,expected:r.expected,top3:r.refs.slice(0,3)})),negative:rows.filter(r=>!r.expected.length).map(r=>({id:r.id,query:r.query,refs:r.refs.slice(0,3),status:r.status}))},null,2));
