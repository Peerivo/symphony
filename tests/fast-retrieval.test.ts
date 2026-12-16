import test from "node:test";
import assert from "node:assert/strict";
import {readCompactSearch,fastPublicSearch,combineSearchCandidates} from "../lib/fast-retrieval";
import {configuredCompactSearchPlanner} from "../lib/model-provider";
test("fast retrieval independently ranks local sources, verifies addresses and only calls planner once",async()=>{
 const raw={queries:["любите врагов ваших"],references:["Matt.5.44","Fake.1.1"],themes:["молитва за врагов"]};
 const p=readCompactSearch(raw)!;assert.ok(p.localRefs.includes("Matt.5.44"));assert.deepEqual(p.modelRefs,["Matt.5.44"]);
 assert.equal(combineSearchCandidates(["Matt.5.44","Luke.6.27"],["Luke.6.27","Acts.7.60"])[0],"Luke.6.27");
 let calls=0;const r=await fastPublicSearch("Можно ли молиться за врагов?",async()=>{calls++;return raw});
 assert.equal(calls,1);assert.equal(r?.aiStatus,"SOURCES_READY");assert.ok(r?.scripture.length);assert.equal(r?.aiAnswer,null);
 const exact=await fastPublicSearch("Ин. 3:16",async()=>{calls++;return raw});
 assert.equal(calls,1);assert.equal(exact?.scripture[0].osis,"John.3.16");
 assert.equal((await fastPublicSearch("Как молиться?",async()=>{throw Error("transport")}))?.aiStatus,"PLANNER_UNAVAILABLE");
 assert.equal(configuredCompactSearchPlanner({}),null);
});
