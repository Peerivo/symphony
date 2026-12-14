import test from "node:test";
import assert from "node:assert/strict";
import {planSemanticSearch,plannerInput,readPlannerResult} from "../lib/semantic-planner";
import {configuredPlanner} from "../lib/model-provider";
import {concepts} from "../lib/scripture-concepts";
import {indexedVerse} from "../lib/scripture-index";
import {retrieveScripture} from "../lib/concept-retrieval";
const ctx={purpose:"auto" as const,previousReferences:[]};
test("every thematic address and relationship resolves, all concept IDs unique",()=>{
 assert.equal(concepts.length,45);
 assert.equal(new Set(concepts.map(c=>c.id)).size,45);
 for(const c of concepts){
  assert.ok(c.refs.every(r=>!!indexedVerse(r)),c.id);
  assert.ok(c.related.every(r=>concepts.some(c=>c.id===r)),c.id);
 }
});
test("planner bypasses exact references, remembered quotations and contextual followups",async()=>{
 const model=async()=>assert.fail("should not call");
 for(const q of ["Ин 3:16","Коран 4:171","любите врагов ваших"])assert.equal((await planSemanticSearch(q,ctx,model)).status,"SKIPPED");
 assert.equal((await planSemanticSearch("Почему?",{...ctx,previousReferences:["John.3.16"]},model)).status,"SKIPPED");
});
test("planner keeps only corpus-valid refs, catalog themes and bounded hypotheses",async()=>{
 const p=await planSemanticSearch("Как жить по совести?",ctx,async input=>{
  assert.equal(input.question,"Как жить по совести?");
  assert.ok(input.themes.some(t=>t.id==="conscience"));
  assert.ok(!Object.hasOwn(input,"expected"));
  return {queries:["чистая совесть"],references:["Rom.2.15","John.999.999"],themes:["conscience","invented"]};
 });
 assert.equal(p.status,"MODEL");assert.deepEqual(p.themes,["conscience"]);
 assert.ok(p.expansion.references.includes("Rom.2.15"));
 assert.ok(!p.expansion.references.includes("John.999.999"));
 assert.ok(retrieveScripture("Как жить по совести?",ctx,[],12,{searchExpansion:p.expansion}).references.includes("Rom.2.15"));
 assert.equal(readPlannerResult({queries:[],references:[],themes:[],answer:"untrusted"}),null);
 assert.equal((await planSemanticSearch("Что такое совесть?",ctx,async()=>{throw Error("offline")})).status,"FALLBACK");
});
test("configured planner defaults off and uses distinct instructions on approved endpoint",async()=>{
 assert.equal(configuredPlanner({}),null);
 let request:Record<string,unknown>|null=null;
 const env={SYMPHONY_AI_ENABLED:"true",SYMPHONY_PLANNER_ENABLED:"true",SYMPHONY_AI_API_KEY:"test-only",SYMPHONY_AI_MODEL:"test",SYMPHONY_AI_ENDPOINT:"https://example.invalid/chat/completions",SYMPHONY_AI_ALLOWED_ORIGIN:"https://example.invalid"};
 const planner=configuredPlanner(env,async(_url,init)=>{
  request=JSON.parse(String(init?.body));
  return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify({queries:["совесть"],references:["Rom.2.15"],themes:["conscience"]})}}]}));
 });
 assert.ok(planner);assert.equal((await planSemanticSearch("Как жить по совести?",ctx,planner)).status,"MODEL");
 assert.ok(request);assert.match(JSON.stringify(request),/search hypotheses/);assert.doesNotMatch(JSON.stringify(request),/test-only/);
});
