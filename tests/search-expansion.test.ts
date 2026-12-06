import test from "node:test";
import assert from "node:assert/strict";
import {readSearchExpansion,reformulateQuestion,expansionCandidates} from "../lib/search-expansion";
import {scriptureSkill,readSkillInput} from "../lib/scripture-skill";
import {retrieveScripture} from "../lib/concept-retrieval";
import {indexedVerse} from "../lib/scripture-index";
test("bounded model-neutral search suggestions cannot supply evidence or profiles",()=>{
 const valid={queries:["молитва терпение","не моя воля"],references:["Matt.26.39"]};
 assert.deepEqual(readSearchExpansion(valid),valid);
 for(const x of [{...valid,religion:"x"},{...valid,queries:Array(4).fill("молитва")},{...valid,references:["John.99.1"]},{...valid,references:["https://evil.invalid"]},{...valid,queries:[""]},{...valid,queries:["а".repeat(121)]}])assert.equal(readSearchExpansion(x),null);
 assert.equal(readSkillInput({query:"тест",searchExpansion:{...valid,text:"поддельный стих"}}),null);
 assert.ok(expansionCandidates(valid.queries,valid.references).every(r=>!!indexedVerse(r)));
});
test("question wrappers preserve remembered quotation and negation",()=>{
 assert.deepEqual(reformulateQuestion("Где в Библии сказано: не судите?"),["не судите"]);
 assert.deepEqual(reformulateQuestion("Ин 5:4"),[]);
 assert.equal(retrieveScripture("Где сказано: старое вино лучше?").references[0],"Luke.5.39");
});
test("model-neutral planner can supply bounded search hints, but exact and follow-up scope win",async()=>{
 const searchExpansion={queries:["не моя воля но твоя"],references:["Matt.26.39","2Cor.12.9"]};
 const input=readSkillInput({query:"Почему Бог не отвечает на мои молитвы?",searchExpansion})!;
 const p=await scriptureSkill(input);
 assert.deepEqual(p.retrievalPlan.suggestedReferences,searchExpansion.references);
 assert.ok(p.retrievalPlan.expandedCandidates.includes("Matt.26.39"));
 assert.ok(p.references.slice(0,5).some(r=>searchExpansion.references.includes(r)));
 assert.ok(p.evidence.every(e=>indexedVerse(e.osis!)?.text===e.text));
 const exact=await scriptureSkill({...input,query:"Ин 5:4"});
 assert.deepEqual(exact.references,["John.5.4"]);assert.deepEqual(exact.retrievalPlan.suggestedQueries,[]);
 const follow=await scriptureSkill({...input,query:"Почему?",context:{purpose:"auto",previousReferences:["John.5.4"]}});
 assert.deepEqual(follow.references,["John.5.4"]);assert.deepEqual(follow.retrievalPlan.suggestedReferences,[]);
 const quran=await scriptureSkill({...input,query:"Коран 4:171"});
 assert.deepEqual(quran.references,[]);assert.deepEqual(quran.retrievalPlan.expandedCandidates,[]);
});
