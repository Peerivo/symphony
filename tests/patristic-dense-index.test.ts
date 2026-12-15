import test from "node:test";
import assert from "node:assert/strict";
import {rankPatristicDense} from "../lib/patristic-dense-index";
import {questionEncoder} from "../lib/known-question-index";
test("reject unverified index and incompatible query encoder",()=>{
 const q={...questionEncoder,vector:Array.from({length:768},(_,i)=>Number(i===0))};
 assert.throws(()=>rankPatristicDense({},Buffer.from("[]"),Buffer.alloc(0),q),/patristic_index_mismatch/);
 assert.throws(()=>rankPatristicDense({},Buffer.from("[]"),Buffer.alloc(0),{...q,revision:"wrong"}),/patristic_encoder_mismatch/);
});
