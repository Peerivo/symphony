import test from "node:test";
import assert from "node:assert/strict";
import {patristicSummarySources,searchPatristicSummaries,patristicSection} from "../lib/patristic-texts";
import {summaryBatches,validateSummaryBatch} from "../lib/patristic-summary-batch";
import {configuredPatristicSummarizer} from "../lib/model-provider";
test("batch validation binds draft to original and refuses invented, duplicate and stale sources",()=>{
 const s=patristicSummarySources().find(s=>s.sectionId==="feofan1881-256")!;
 const x={sectionId:s.sectionId,summary:"Христианская любовь проверяется отношением к врагам и проявляется в благословении, благотворении и молитве за них.",anchor:"Настоящая же христианская любовь опробуется отношением к недругам."};
 const out=validateSummaryBatch({records:[x]},[s]);assert.equal(out.length,1);assert.equal(out[0].sourceSha256,s.sourceSha256);assert.equal(out[0].status,"DRAFT");
 assert.deepEqual(validateSummaryBatch({records:[{...x,anchor:"Не существующая в тексте цитата"}]},[s]),[]);
 assert.deepEqual(validateSummaryBatch({records:[x,x]},[s,s]),[]);
 assert.deepEqual(validateSummaryBatch({records:[x]},[{...s,text:s.text+"!"}]),[]);
 assert.deepEqual(validateSummaryBatch({records:[{...x,sectionId:"unknown"}]},[s]),[]);
 assert.equal(configuredPatristicSummarizer({}),null);
 const batches=summaryBatches(patristicSummarySources());assert.equal(batches.flat().length,385);assert.ok(batches.every(b=>b.length<=6&&b.reduce((n,x)=>n+x.text.length,0)<=16000));
});

test("cached thoughts return original source-linked thematic candidates, no fabricated verse relation",()=>{
 const found=searchPatristicSummaries(["гордость препятствует искренней исповеди"]);
 const hit=found.find(r=>r.id==="feofan1881-084");
 assert.ok(hit);assert.equal(hit.relation,"SUMMARY_CANDIDATE");
 assert.equal(hit.text,patristicSection(hit.id)!.text);
 assert.equal(hit.checksum,hit.summary.sourceSha256);
 assert.deepEqual(hit.linkedLabels,[]);
 assert.ok(!searchPatristicSummaries(["гордость препятствует искренней исповеди"],[hit.id]).some(r=>r.id===hit.id));
 assert.deepEqual(searchPatristicSummaries(["Ин. 3:16"]),[]);
});
