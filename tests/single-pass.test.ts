import test from "node:test";
import assert from "node:assert/strict";
import {evaluateSinglePass} from "../lib/single-pass";
import {indexedVerse} from "../lib/scripture-index";
import {configuredSinglePass} from "../lib/model-provider";
test("one-pass draft checks original corpus and never claims theological verification",()=>{
 const ref="Matt.5.44",quote=indexedVerse(ref)!.text;
 const plan={queries:["любите врагов ваших"],references:[ref],themes:["молитва за врагов"],statements:[{text:"Христос учит молиться за врагов.",citations:[{reference:ref,quote}]}]};
 const r=evaluateSinglePass("Можно ли молиться за врагов?",plan);
 assert.equal(r.status,"QUOTES_VERIFIED_DRAFT");assert.ok(r.refs.includes(ref));assert.ok(r.statements.length);
 assert.equal(evaluateSinglePass("Можно ли молиться за врагов?",{...plan,statements:[{...plan.statements[0],citations:[{reference:ref,quote:"несуществующая цитата"}]}]}).status,"CITATION_FAILED");
 assert.equal(evaluateSinglePass("Можно ли молиться за врагов?",{...plan,statements:[]}).status,"ABSTAINED");
 assert.equal(configuredSinglePass({}),null);
});
