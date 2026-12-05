import test from "node:test";
import assert from "node:assert/strict";
import {readSkillInput,scriptureSkill} from "../lib/scripture-skill";
import {dialogueGoal} from "../lib/dialogue-plan";
import {searchSparseVectors,indexedVerse} from "../lib/scripture-index";
import {validateSynthesis} from "../lib/answer";
const fresh={purpose:"auto" as const,previousReferences:[]};
test("precomputed sparse cosine uses actual verse text, exact addresses and no model",()=>{
 assert.equal(searchSparseVectors("Ин 5:4")[0]?.osis,"John.5.4");
 assert.ok(searchSparseVectors("старое вино лучше",5).some(v=>v.osis==="Luke.5.39"));
 assert.deepEqual(searchSparseVectors("несуществующееабракадабра"),[]);
});
test("purpose is a query hypothesis, not a religion profile",()=>{
 assert.equal(dialogueGoal("Как перестать злиться?",fresh),"practical");
 assert.equal(dialogueGoal("Как ответить на упрек об иконах?",fresh),"apologetics");
 assert.equal(dialogueGoal("Сравни ислам и христианство",fresh),"comparison");
 assert.equal(dialogueGoal("Когда возник этот обычай?",fresh),"historical");
 assert.equal(dialogueGoal("Ин 5:4",fresh),"reference");
 assert.equal(readSkillInput({query:"тест",religion:"x"}),null);
 assert.equal(readSkillInput({query:"тест",context:{...fresh,religion:"x"}}),null);
 assert.equal(readSkillInput({query:"тест",maxBytes:NaN}),null);
 assert.equal(readSkillInput({query:"тест",topicId:"unknown"}),null);
});
test("model-neutral evidence, byte budget, verified quote and follow-up",async()=>{
 const p=await scriptureSkill({query:"Ин 5:4",maxBytes:3000});
 assert.equal(p.status,"EVIDENCE_FOUND");assert.equal(p.evidence[0].text,indexedVerse("John.5.4")?.text);
 assert.ok(Buffer.byteLength(JSON.stringify(p.modelInput),"utf8")<=3000);
 assert.equal(p.commentaryLinks[0].url,"https://azbyka.ru/biblia/in/?Jn.5:4=");
 assert.ok(validateSynthesis({statements:[{text:"Проверка",citations:[{evidenceId:p.evidence[0].id,quote:p.evidence[0].text}]}]},p.evidence));
 assert.equal(validateSynthesis({statements:[{text:"Проверка",citations:[{evidenceId:p.evidence[0].id,quote:"invented"}]}]},p.evidence),null);
 const follow=await scriptureSkill({query:"Почему?",context:{...fresh,previousReferences:["John.5.4"]}});
 assert.equal(follow.usedHistory,true);assert.equal(follow.references[0],"John.5.4");
 const quran=await scriptureSkill({query:"Коран 4:171"});
 assert.equal(quran.evidence[0].kind,"QURAN_TEXT");assert.equal(quran.references.length,0);
 const compare=await scriptureSkill({query:"Как христиане и мусульмане понимают Иисуса?",topicId:"compare:christ"});
 assert.equal(compare.goal,"comparison");assert.equal(compare.requiredGroups.length,2);
 assert.ok(compare.requiredGroups.every(g=>g.some(id=>compare.evidence.some(e=>e.id===id))));
 await assert.rejects(scriptureSkill({query:"тест"},{}),/invalid_dense_ranks/);
});
