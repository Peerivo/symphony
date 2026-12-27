import test from "node:test";
import assert from "node:assert/strict";
import {metrics} from "../scripts/evaluate-dialogue";
test("retrieval metrics count unique hits, penalize missing ranks and reward order",()=>{
 assert.deepEqual(metrics([],["A"]),{hit:0,precision:0,recall:0,mrr:0,ndcg:0});
 const m=metrics(["x","A","A"],["A","B"]);
 assert.equal(m.mrr,.5);
 assert.equal(m.precision,.2);
 assert.equal(m.recall,.5);
 assert.equal(m.ndcg,1/(Math.log2(3)+1));
 assert.equal(metrics(["A","B"],["A","B"]).ndcg,1);
});
