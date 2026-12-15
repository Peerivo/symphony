import test from "node:test";
import assert from "node:assert/strict";
import {configuredQuestionShortlist} from "../lib/question-encoder-provider";
import {questionEncoder,questionCatalogHash} from "../lib/known-question-index";
const context={purpose:"auto" as const,previousReferences:[]};
const env={SYMPHONY_QUESTION_ENCODER_ENABLED:"true",SYMPHONY_QUESTION_VECTOR_DIR:"/operator/index",SYMPHONY_QUESTION_ENCODER_ENDPOINT:"https://encoder.example.test/encode",SYMPHONY_QUESTION_ENCODER_ALLOWED_ORIGIN:"https://encoder.example.test"};
test("encoder is disabled by default; exact and reference requests never leave process",async()=>{
 assert.equal(configuredQuestionShortlist({}),null);
 assert.equal(configuredQuestionShortlist({...env,SYMPHONY_QUESTION_ENCODER_ENDPOINT:"http://encoder.example.test/encode"}),null);
 assert.equal(configuredQuestionShortlist({...env,SYMPHONY_QUESTION_ENCODER_ENDPOINT:"https://other.example.test/encode"}),null);
 let count=0;const f=(async()=>{count++;throw Error("unexpected")}) as typeof fetch;
 const shortlist=configuredQuestionShortlist(env,f)!;
 assert.equal(await shortlist("Как простить обидчика",context),undefined);
 assert.equal(await shortlist("Ин. 3:16",context),undefined);assert.equal(count,0);
});
test("approved endpoint obtains bounded candidate list including pending cards",async()=>{
 const fetcher=(async(url,init)=>{
  assert.equal(url,env.SYMPHONY_QUESTION_ENCODER_ENDPOINT);
  assert.equal(init?.redirect,"error");
  assert.deepEqual(JSON.parse(init?.body as string),{query:"Хлеб и вино на литургии остаются просто памятными знаками?",modelId:questionEncoder.modelId,revision:questionEncoder.revision});
  return Response.json({vector:"mock"});
 }) as typeof fetch;
 const search=(dir:string,raw:unknown,delta?:string)=>{
  assert.equal(dir,"/operator/index");assert.deepEqual(raw,{vector:"mock"});assert.equal(delta,undefined);
  return {mode:"CANDIDATES_ONLY" as const,modelId:questionEncoder.modelId,catalogSha256:questionCatalogHash(),indexedFormulations:114,pendingFormulations:60,protectedCandidates:[{id:"AP16",question:"Крещение",score:.82},{id:"AP15",question:"Причастие",score:.81},{id:"AP09",question:"Иконы",score:.80}],candidates:[{id:"AP16",question:"Крещение",score:.82},{id:"AP15",question:"Причастие",score:.81},{id:"AP09",question:"Иконы",score:.80}]};
 };
 const ids=await configuredQuestionShortlist(env,fetcher,search)! ("Хлеб и вино на литургии остаются просто памятными знаками?",context);
 assert.equal(ids?.[0],"AP15");assert.ok(ids?.includes("P30"));assert.equal(ids?.length,23);
 assert.equal(await configuredQuestionShortlist(env,(async()=>new Response("",{status:503})) as typeof fetch,search)! ("Хлеб и вино на литургии остаются просто памятными знаками?",context),undefined);
});
