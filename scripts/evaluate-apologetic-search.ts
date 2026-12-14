import corpus from "../fixtures/apologetics/disputed-passages-v1.json";
import {retrieveScripture} from "../lib/concept-retrieval";
import {consensusSearch} from "../lib/consensus-search";
const rows=corpus.cases.map(c=>{
 const baseline=retrieveScripture(c.question);
 const consensus=consensusSearch(c.question,0,baseline);
 const score=(refs:string[])=>{const hits=c.disputedReferences.filter(r=>refs.slice(0,10).includes(r));const context=c.contextReferences.filter(r=>refs.slice(0,10).includes(r));return {refs:refs.slice(0,10),hit:!!hits.length,disputedRecall:hits.length/c.disputedReferences.length,contextRecall:context.length/c.contextReferences.length}};
 return {id:c.id,baseline:score(baseline.references),consensus:score(consensus.references)};
});
console.log(JSON.stringify({version:1,method:"Draft apologetics development diagnostic; authored questions and incomplete qrels; not independent; primary disputed passage hit and context coverage separately; no language model or patristic retrieval",count:rows.length,baselineHits:rows.filter(r=>r.baseline.hit).length,consensusHits:rows.filter(r=>r.consensus.hit).length,rows},null,2));
