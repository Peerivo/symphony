import type {PlannerModel} from "../lib/semantic-planner";
import type {AnswerModel} from "../lib/answer";
import {generalQuestion,channelMaterial} from "../lib/channel-selection";
import {readCompactSearch} from "../lib/fast-retrieval";
import {compactPublicAnswer,publicSearch,publicSearchByModelAddresses} from "../lib/public-search";

// A single opt-in submission may use two ordinary slots in the quota-limited corpus cycle.
// It never enters the public question catalogue, run samples, or search index.
export async function selectionWriter(token:string,planner:PlannerModel,answerer:AnswerModel,ready:()=>Promise<void>,request:typeof fetch=fetch){
 if(!/^[a-f0-9]{64}$/.test(token))return;
 async function call(path:string,data:unknown){
  const res=await request("http://127.0.0.1:3568/"+path,{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+token},
   body:JSON.stringify(data),signal:AbortSignal.timeout(3000),redirect:"error",cache:"no-store"});
  if(!res.ok)throw Error("selection_transport");
  return res.json();
 }
 const row=await call("claim",{});
 if(!row)return;
 const {id,seq,question}=row;
 let item=null;
 try{
  if(typeof question!=="string")return;
  const known=row.revision===true?publicSearch(question)?.answer?.question===question:false;
  if(!known&&generalQuestion(question)!==question)return;
  await ready();
  const raw=await planner({question,purpose:"auto",themes:[]});
  const plan=readCompactSearch(raw);
  if(!plan?.refs.length)return;
  const r=publicSearchByModelAddresses(question,plan.refs,plan.queries);
  if(!r)return;
  await ready();
  // Do not transmit the owner's edits, private notes or earlier draft.
  const revise:AnswerModel=input=>answerer({...input,question:input.question+"\nДля новой редакции начни с конкретной жизненной ситуации. Дай короткий прямой ответ простыми словами и закончи посильным практическим шагом. Используй только подтверждённые места."});
  const draft=await compactPublicAnswer(r,row.revision===true?revise:answerer);
  if(draft?.status!=="DRAFT_AI"||!draft.statements.length)return;
  const answer=draft.statements.map(s=>s.text).join("\n");
  if(/https?:|@|www\.|\d[\d -]{6,}\d/iu.test(answer))return;
  item=channelMaterial(r,answer,draft.statements.flatMap(s=>s.sources.map(c=>c.id)));
 }finally{await call("finish",{id,seq,item})}
}
