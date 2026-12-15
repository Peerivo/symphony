import test from "node:test";
import assert from "node:assert/strict";
import {explicitPatristicReferences,patristicTextStats,searchPatristicTexts,patristicSection,patristicDraftEvidence} from "../lib/patristic-texts";
import {synthesize} from "../lib/answer";
test("all historical sermons, paragraph offsets and verified Scripture links preserved",()=>{
 assert.deepEqual(patristicTextStats("feofan1863-"),{sections:33,paragraphs:398,characters:301135,paragraphReferenceLinks:725,distinctReferences:549,unresolvedCitationOccurrences:2});
 const r=searchPatristicTexts("Гал. 1:8");
 assert.equal(r.filter(x=>x.parent.startsWith("feofan1863-")).length,2);
 for(const p of r.filter(x=>x.parent.startsWith("feofan1863-"))){
  const s=patristicSection(p.parent)!;
  assert.equal(s.text.slice(p.start,p.end),p.text);
  assert.deepEqual(p.matchedReferences,["Gal.1.8"]);
  assert.equal(p.relation,"CITES");
 }
 assert.deepEqual(searchPatristicTexts("Как приготовить пиццу?"),[]);
});
test("citation parser distinguishes continuation, chapter and book; unknown book remains unresolved",()=>{
 assert.deepEqual(explicitPatristicReferences("(1Кор. 1, 10, 3:3, Гал. 5, 20)").references,["1Cor.1.10","1Cor.3.3","Gal.5.20"]);
 assert.deepEqual(explicitPatristicReferences("(2Тим. 1, 8-9, 13)").references,["2Tim.1.8","2Tim.1.9","2Tim.1.13"]);
 assert.deepEqual(explicitPatristicReferences("(Прем. 1, 4)"),{references:[],unresolved:["Прем. 1, 4"]});
});
test("real patristic source can be cited in draft; fabricated or changed excerpts rejected",async()=>{
 const rows=searchPatristicTexts("Как познавать христианство через жизнь?");
 assert.equal(rows[0].parent,"feofan1863-19");
 const evidence=patristicDraftEvidence(rows.slice(0,1));
 assert.equal(evidence.length,1);
 assert.deepEqual(patristicDraftEvidence([{...rows[0],text:"Поддельный текст"}]),[]);
 const e=evidence[0],groups=[[e.id]];
 const r=await synthesize("Как познавать христианство через жизнь?",evidence,async()=>({statements:[{text:"Святитель связывает познание с деятельной христианской жизнью.",citations:[{evidenceId:e.id,quote:e.text.slice(0,100)}]}]}),groups,16000);
 assert.equal(r.status,"DRAFT_AI");
 const bad=await synthesize("Как познавать христианство?",evidence,async()=>({statements:[{text:"Подделка",citations:[{evidenceId:e.id,quote:"несуществующая цитата"}]}]}),groups,16000);
 assert.equal(bad.status,"CITATION_VALIDATION_FAILED");
});
