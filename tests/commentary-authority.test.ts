import test from "node:test";
import assert from "node:assert/strict";
import {rankCommentary} from "../lib/federated-research";
import {selectModelEvidence} from "../lib/answer";
import {draftingRules} from "../lib/dialogue-plan";
import type {Evidence} from "../lib/research";
const base={kind:"EXTERNAL_COMMENTARY",truncated:false,source:"Test source",url:"https://example.invalid",locator:"p1",modelEligible:true} as const;
const author:Evidence={...base,id:"a",sourceAuthority:"AUTHOR_COMMENTARY",attribution:"Author",text:"прощение обиды прощать врагов"};
const saint:Evidence={...base,id:"s",sourceAuthority:"PATRISTIC",attribution:"Saint",text:"любовь к ближнему"};
test("supplementary commentary does not outrank patristic evidence; authority reaches model",()=>{
 assert.deepEqual(rankCommentary("прощение обиды",[author,saint]).map(e=>e.id),["s","a"]);
 const p=selectModelEvidence("test",[author,saint],[],10000);
 assert.deepEqual(p.selected.map(e=>e.id),["s","a"]);
 assert.equal(p.input.evidence[1].sourceAuthority,"AUTHOR_COMMENTARY");
 assert.ok(draftingRules.some(r=>r.includes("AUTHOR_COMMENTARY")&&r.includes("частное мнение")));
});
