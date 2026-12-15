import {readFileSync} from "node:fs";
import {rankKnownQuestionVectors,questionEncoder} from "../lib/known-question-index";
import {validateQuestionBundle} from "./import-known-question-bundle";
import {contrastQuestions} from "../lib/question-contrast";
import fixture from "../fixtures/evaluation/known-question-challenge-v2.json";
const file=process.argv[2];if(!file)throw Error("bundle required");
const raw=JSON.parse(readFileSync(file,"utf8")),bundle=validateQuestionBundle(raw),qs=Buffer.from(raw.challenge.vectorsBase64,"base64"),dim=questionEncoder.dimensions;
const rows=fixture.cases.map((c,i)=>{
 const vector=Array.from({length:dim},(_,j)=>qs.readFloatLE((i*dim+j)*4));
 const base=rankKnownQuestionVectors(bundle.manifest,bundle.vectors,{...questionEncoder,vector});
 const rerank=contrastQuestions(c.query,base.candidates);
 return {id:c.id,query:c.query,expected:c.expected,before:base.candidates.map(c=>c.id),after:rerank.candidates.map(c=>c.id),mode:rerank.mode};
});
const positive=rows.filter(c=>c.expected!==null);
console.log(JSON.stringify({method:"Development diagnostic; contrast rules written after seeing failures. Not independent. Shortlist only; no automatic answers.",count:rows.length,positive:positive.length,hit1Before:positive.filter(c=>c.before[0]===c.expected).length,hit1After:positive.filter(c=>c.after[0]===c.expected).length,hit3:positive.filter(c=>c.after.includes(c.expected!)).length,changed:rows.filter(c=>c.before[0]!==c.after[0]).length,rows},null,2));
