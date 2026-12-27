import {createHash} from "node:crypto";
export type SummarySource={sectionId:string;sourceSha256:string;author:string;work:string;locator:string;text:string};
export type GeneratedSummary={sectionId:string;sourceSha256:string;summary:string;anchor:string;status:"DRAFT";method:"GIGACHAT_DRAFT_V1"};
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==="object"&&!Array.isArray(x);
const keys=(x:Record<string,unknown>,k:string)=>Object.keys(x).sort().join(",")===k;
const hash=(s:string)=>createHash("sha256").update(s).digest("hex");
const space=(s:string)=>s.replace(/[\u00a0\u202f\u2009]/g," ");
export function validateSummaryBatch(raw:unknown,sources:readonly SummarySource[]){
 if(!obj(raw)||!keys(raw,"records")||!Array.isArray(raw.records)||raw.records.length>sources.length)return [];
 const byId=new Map(sources.map(s=>[s.sectionId,s])),counts=new Map<string,number>(),out:GeneratedSummary[]=[];
 for(const x of raw.records)if(obj(x)&&typeof x.sectionId==="string")counts.set(x.sectionId,(counts.get(x.sectionId)??0)+1);
 for(const x of raw.records){
  if(!obj(x)||!keys(x,"anchor,sectionId,summary")||typeof x.sectionId!=="string"||counts.get(x.sectionId)!==1||typeof x.summary!=="string"||x.summary.trim()!==x.summary||x.summary.length<80||x.summary.length>400||/[<>\r\n]/u.test(x.summary)||typeof x.anchor!=="string"||x.anchor.trim().length<15||x.anchor.length>100)continue;
  const src=byId.get(x.sectionId);
  if(!src||hash(src.text)!==src.sourceSha256)continue;
  const i=space(src.text).indexOf(space(x.anchor));if(i<0)continue;
  out.push({sectionId:src.sectionId,sourceSha256:src.sourceSha256,summary:x.summary,anchor:src.text.slice(i,i+x.anchor.length),status:"DRAFT",method:"GIGACHAT_DRAFT_V1"});
 }
 return out;
}
export function summaryBatches(sources:readonly SummarySource[],maxRecords=6,maxChars=16000){
 const out:SummarySource[][]=[];let batch:SummarySource[]=[],n=0;
 for(const s of sources){
  if(s.text.length>maxChars)throw Error("summary_source_exceeds_batch_budget");
  if(batch.length&&(batch.length>=maxRecords||n+s.text.length>maxChars)){out.push(batch);batch=[];n=0}
  batch.push(s);n+=s.text.length;
 }
 if(batch.length)out.push(batch);
 return out;
}
