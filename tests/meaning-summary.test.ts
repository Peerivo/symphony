import fixture from "../fixtures/patristic/section-summaries-v1.json";
import test from "node:test";
import assert from "node:assert/strict";
import {configuredMeaningOnly,readMeaningOnly} from "../lib/model-provider";
import {patristicSectionSummary,patristicSummaryCoverage,directFeofanReadings} from "../lib/patristic-texts";
test("meaning only forbids addresses and separate answer fields",async()=>{
 assert.equal(configuredMeaningOnly({}),null);
 assert.equal(readMeaningOnly({queries:["Мф. 5:44"],themes:[]}),null);
 assert.equal(readMeaningOnly({queries:["любовь к врагам"],themes:[],references:[]}),null);
 const env={SYMPHONY_AI_ENABLED:"true",SYMPHONY_MEANING_ONLY_ENABLED:"true",SYMPHONY_AI_API_KEY:"synthetic",SYMPHONY_AI_ENDPOINT:"https://foundation-models.api.cloud.ru/v1/chat/completions",SYMPHONY_AI_ALLOWED_ORIGIN:"https://foundation-models.api.cloud.ru",SYMPHONY_AI_MODEL:"GigaChat/test"};
 let calls=0;
 const model=configuredMeaningOnly(env,async(_,init)=>{calls++;const body=JSON.parse(String(init?.body));assert.equal(body.max_tokens,350);assert.match(body.messages[0].content,/Не подбирай стихи/);return Response.json({choices:[{finish_reason:"stop",message:{role:"assistant",content:JSON.stringify({queries:["любовь к врагам"],themes:["молитва за обидчиков"]})}}]})});
 assert.ok(model);assert.ok(readMeaningOnly(await model({question:"Можно ли молиться за врагов?"})));assert.equal(calls,1);
});
test("source-linked draft summaries have explicit coverage and never invent missing records",()=>{
 const count=fixture.records.length;
 assert.ok(count>=268);
 assert.equal(new Set(fixture.records.map(r=>r.sectionId)).size,count);
 assert.deepEqual(patristicSummaryCoverage(),{eligible:385,draftSummaries:count,pending:385-count});
 assert.equal(patristicSectionSummary("unknown"),null);
 assert.match(patristicSectionSummary("feofan1881-256")!.text,/молиться/);
 const row=directFeofanReadings(["Matt.5.44"],20).sections.find(x=>x.id==="feofan1881-256");
 assert.ok(row?.summary);assert.equal(row.summary.sourceSha256,row.checksum);assert.equal(row.summary.status,"DRAFT");
});
