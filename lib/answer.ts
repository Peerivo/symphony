import type {Evidence} from "./research";
export type ModelInput={question:string;evidence:{id:string;kind:string;source:string;locator:string;text:string}[]};
export type AnswerModel=(input:ModelInput)=>Promise<unknown>;
type Citation={evidenceId:string;quote:string};
type Statement={text:string;citations:Citation[]};
const plain=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const keys=(v:Record<string,unknown>,expected:string[])=>Object.keys(v).sort().join(",")===[...expected].sort().join(",");
export function validateSynthesis(value:unknown,evidence:readonly Evidence[]):Statement[]|null{
 if(!plain(value)||!keys(value,["statements"])||!Array.isArray(value.statements)||!value.statements.length||value.statements.length>8)return null;
 const byId=new Map(evidence.map(e=>[e.id,e]));
 const out:Statement[]=[];
 for(const raw of value.statements){
  if(!plain(raw)||!keys(raw,["text","citations"])||typeof raw.text!=="string"||!raw.text.trim()||raw.text.length>1200||!Array.isArray(raw.citations)||!raw.citations.length||raw.citations.length>4)return null;
  const citations:Citation[]=[];
  for(const c of raw.citations){
   if(!plain(c)||!keys(c,["evidenceId","quote"])||typeof c.evidenceId!=="string"||typeof c.quote!=="string"||c.quote.trim().length<4||c.quote.length>1200)return null;
   const e=byId.get(c.evidenceId);
   if(!e||!e.text.includes(c.quote)||e.truncated||e.modelEligible!==true)return null;
   citations.push({evidenceId:c.evidenceId,quote:c.quote});
  }
  out.push({text:raw.text,citations});
 }
 return out;
}
export async function synthesize(question:string,evidence:readonly Evidence[],model:AnswerModel,requiredGroups:readonly (readonly string[])[]=[]){
 const eligible=evidence.filter(e=>e.modelEligible===true&&!e.truncated);
 if(!eligible.length||requiredGroups.some(group=>!group.some(id=>eligible.some(e=>e.id===id))))return {status:"INSUFFICIENT_EVIDENCE" as const,statements:[]};
 const input={question,evidence:eligible.map(({id,kind,source,locator,text})=>({id,kind,source,locator,text}))};
 let result:unknown;try{result=await model(input)}catch{return {status:"MODEL_UNAVAILABLE" as const,statements:[]}}
 const statements=validateSynthesis(result,eligible);
 if(!statements||requiredGroups.some(group=>!statements.some(s=>s.citations.some(c=>group.includes(c.evidenceId)))))return {status:"CITATION_VALIDATION_FAILED" as const,statements:[]};
 return {status:"DRAFT_AI" as const,statements};
}
