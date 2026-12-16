import test from "node:test";
import assert from "node:assert/strict";
import {POST} from "../app/api/public-search/route";
import {indexedVerse} from "../lib/scripture-index";
test("fast route keeps consent, uses one planning call and a separate grounded answer call",async()=>{
 const env={SYMPHONY_AI_ENABLED:"true",SYMPHONY_PUBLIC_AI_ENABLED:"true",SYMPHONY_COMPACT_SEARCH_ENABLED:"true",SYMPHONY_AI_API_KEY:"synthetic",SYMPHONY_AI_ENDPOINT:"https://foundation-models.api.cloud.ru/v1/chat/completions",SYMPHONY_AI_ALLOWED_ORIGIN:"https://foundation-models.api.cloud.ru",SYMPHONY_AI_MODEL:"GigaChat/test",APP_ORIGIN:"http://localhost:3565"};
 const original={...process.env},oldFetch=globalThis.fetch;
 let calls=0;
 try{
  Object.assign(process.env,env);delete process.env.CREDENTIALS_DIRECTORY;
  globalThis.fetch=async(_,init)=>{
   calls++;
   const req=JSON.parse(String(init?.body)),input=JSON.parse(req.messages[1].content);
   const payload=input.evidence?{statements:[{text:"Христос заповедует молиться за врагов.",citations:[{evidenceId:"synodal:Matt.5.44",quote:indexedVerse("Matt.5.44")!.text}]}]}:{queries:["любите врагов ваших"],references:["Matt.5.44"],themes:["молитва за врагов"]};
   return Response.json({choices:[{finish_reason:"stop",message:{role:"assistant",content:JSON.stringify(payload)}}]});
  };
  const query="Можно ли молиться за врагов?";
  const request=(body:unknown,origin="http://localhost:3565")=>new Request("http://localhost:3565/api/public-search",{method:"POST",headers:{origin,"content-type":"application/json"},body:JSON.stringify(body)});
  assert.equal((await POST(request({query,consent:true},"https://other.invalid"))).status,403);
  assert.equal((await POST(request({query,phase:"answer",references:["Matt.5.44"]}))).status,400);
  const local=await POST(request({query}));assert.equal(local.status,200);assert.equal(calls,0);
  const plan=await POST(request({query,consent:true}));assert.equal(plan.status,200);
  const data=await plan.json();assert.equal(data.aiStatus,"SOURCES_READY");assert.equal(calls,1);
  assert.ok(data.scripture.some((s:{osis:string})=>s.osis==="Matt.5.44"));
  const answer=await POST(request({query,consent:true,phase:"answer",references:["Matt.5.44"]}));assert.equal(answer.status,200);assert.equal((await answer.json()).aiStatus,"DRAFT_AI");assert.equal(calls,2);
  assert.equal((await POST(request({query,consent:true,phase:"answer",references:["Fake.1.1"]}))).status,400);
  assert.equal(calls,2);
 }finally{globalThis.fetch=oldFetch;for(const k of Object.keys(env).concat("CREDENTIALS_DIRECTORY")){if(original[k]===undefined)delete process.env[k];else process.env[k]=original[k]}}
});
