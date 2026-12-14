import corpus from "../fixtures/apologetics/disputed-passages-v1.json";
import practical from "../fixtures/apologetics/practical-answers-v1.json";
import aliases from "../fixtures/apologetics/question-aliases-v1.json";
import fixture from "../fixtures/evaluation/known-answer-paraphrases-v1.json";
import {knownAnswer} from "../lib/known-answers";
const known=[...corpus.cases.flatMap(c=>[c.question,...aliases[c.id as keyof typeof aliases]].map(query=>({query,expected:c.id}))),...practical.cases.flatMap(c=>[c.question,...c.aliases].map(query=>({query,expected:c.id})))];
function run(cases:{query:string;expected:string|null}[]){
 const rows=cases.map(c=>{const r=knownAnswer(c.query);const id=r?.status==="KNOWN_EDITORIAL_DRAFT"?r.id:null;return {...c,id,match:r?.status==="KNOWN_EDITORIAL_DRAFT"?r.match:r?.status??"NONE",correct:id===c.expected}});
 return {count:rows.length,correct:rows.filter(r=>r.correct).length,positive:rows.filter(r=>r.expected!==null).length,matchedPositive:rows.filter(r=>r.expected!==null&&r.correct).length,negative:rows.filter(r=>r.expected===null).length,correctNegative:rows.filter(r=>r.expected===null&&r.correct).length,wrongAutomatic:rows.filter(r=>!r.correct&&r.id).length,rows};
}
console.log(JSON.stringify({version:1,method:"Known stored wording checks and authored unseen paraphrases; not independent; routing correctness only, not theological answer accuracy",known:run(known),paraphrases:run(fixture.cases)},null,2));
