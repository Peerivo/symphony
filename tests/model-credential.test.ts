import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,writeFileSync,rmSync,unlinkSync,symlinkSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {configuredModelCredential} from "../lib/model-credential";
import {configuredPublicPlanner} from "../lib/model-provider";
test("systemd credential loader accepts its fixed file and fails closed",()=>{
 const dir=mkdtempSync(join(tmpdir(),"symphony-mock-credential-"));
 try{
  const path=join(dir,"symphony-model-api-key"),env={CREDENTIALS_DIRECTORY:dir};
  assert.equal(configuredModelCredential(env),null);
  writeFileSync(path,"synthetic-only\n",{mode:0o600});
  assert.equal(configuredModelCredential(env),"synthetic-only");
  assert.equal(configuredModelCredential({...env,SYMPHONY_AI_API_KEY:"legacy-mock"}),null);
  assert.equal(configuredModelCredential({CREDENTIALS_DIRECTORY:"relative"}),null);
  writeFileSync(path,"bad\nheader");
  assert.equal(configuredModelCredential(env),null);
  writeFileSync(path,"x".repeat(8193));
  assert.equal(configuredModelCredential(env),null);
  assert.equal(configuredModelCredential({SYMPHONY_AI_API_KEY:"legacy-mock"}),"legacy-mock");
  unlinkSync(path);
  const target=join(dir,"other-credential");
  writeFileSync(target,"synthetic-other");
  symlinkSync(target,path);
  assert.equal(configuredModelCredential(env),null);
 }finally{rmSync(dir,{recursive:true,force:true})}
});
test("credential mechanism works with mocked provider only; disabled mode stays off",async()=>{
 const dir=mkdtempSync(join(tmpdir(),"symphony-mock-provider-"));
 try{
  writeFileSync(join(dir,"symphony-model-api-key"),"synthetic-only",{mode:0o600});
  const env={CREDENTIALS_DIRECTORY:dir,SYMPHONY_AI_ENDPOINT:"https://foundation-models.api.cloud.ru/v1/chat/completions",SYMPHONY_AI_ALLOWED_ORIGIN:"https://foundation-models.api.cloud.ru",SYMPHONY_AI_MODEL:"GigaChat/GigaChat-4-708B-A41",SYMPHONY_AI_ENABLED:"true",SYMPHONY_PUBLIC_AI_ENABLED:"true"};
  let calls=0;
  const mock:typeof fetch=async(_url,init)=>{
   calls++;assert.equal(new Headers(init?.headers).get("authorization"),"Bearer synthetic-only");
   return Response.json({choices:[{finish_reason:"stop",message:{role:"assistant",content:'{"queries":[],"references":[],"themes":[]}'}}]});
  };
  assert.equal(configuredPublicPlanner({...env,SYMPHONY_AI_ENABLED:"false"},mock),null);
  assert.equal(configuredPublicPlanner({...env,SYMPHONY_AI_ALLOWED_ORIGIN:"https://other.invalid"},mock),null);
  assert.equal(calls,0);
  assert.deepEqual(await configuredPublicPlanner(env,mock)!({question:"Тест",purpose:"auto",themes:[]}),{queries:[],references:[],themes:[]});
  assert.equal(calls,1);
 }finally{rmSync(dir,{recursive:true,force:true})}
});
