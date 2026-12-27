import type {Evidence} from "./research";
export type ModelInput={question:string;purpose?:string;evidence:{id:string;kind:string;source:string;locator:string;text:string;attribution?:string;edition?:string;sourceAuthority?:Evidence["sourceAuthority"];relation?:Evidence["relation"]}[]};
export type AnswerModel=(input:ModelInput)=>Promise<unknown>;
type Citation={evidenceId:string;quote:string};
type Statement={text:string;citations:Citation[]};
const plain=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const keys=(v:Record<string,unknown>,expected:string[])=>Object.keys(v).sort().join(",")===[...expected].sort().join(",");
// Accept only typographic space equivalence; return the exact original source span.
const typographicSpaces=(s:string)=>s.replace(/[\u00a0\u202f]/g," ");
function originalQuote(text:string,quote:string):string|null{
 if(text.includes(quote))return quote;
 const offset=typographicSpaces(text).indexOf(typographicSpaces(quote));
 return offset<0?null:text.slice(offset,offset+quote.length);
}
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
   if(!e||e.truncated||e.modelEligible!==true)return null;
   const quote=originalQuote(e.text,c.quote);if(quote===null)return null;
   citations.push({evidenceId:c.evidenceId,quote});
  }
  // A genuine supporting span must not mask a second, invented quotation in prose.
  const quoted=[...raw.text.matchAll(/«([^»]+)»|“([^”]+)”|"([^"]+)"/gu)];
  if(quoted.some(m=>!citations.some(c=>originalQuote(byId.get(c.evidenceId)!.text,m[1]??m[2]??m[3]))))return null;
  out.push({text:raw.text,citations});
 }
 return out;
}
export function selectModelEvidence(question:string,evidence:readonly Evidence[],requiredGroups:readonly (readonly string[])[],maxBytes:number,purpose?:string){
 const eligible=evidence.filter(e=>e.modelEligible===true&&!e.truncated);
 const ordered=[...new Map([...requiredGroups.flatMap(g=>eligible.filter(e=>g.includes(e.id)).slice(0,1)),...eligible.filter(e=>e.sourceAuthority!=="AUTHOR_COMMENTARY"),...eligible.filter(e=>e.sourceAuthority==="AUTHOR_COMMENTARY")].map(e=>[e.id,e])).values()];
 const selected:Evidence[]=[];
 const toInput=(rows:Evidence[]):ModelInput=>({question,purpose,evidence:rows.map(({id,kind,source,locator,text,attribution,edition,sourceAuthority,relation})=>({id,kind,source,locator,text,attribution,edition,...(sourceAuthority?{sourceAuthority}:{}),...(relation?{relation}:{})}))});
 for(const e of ordered){
  if(Buffer.byteLength(JSON.stringify(toInput([...selected,e])),"utf8")<=maxBytes)selected.push(e);
 }
 return {selected,input:toInput(selected)};
}
export async function synthesize(question:string,evidence:readonly Evidence[],model:AnswerModel,requiredGroups:readonly (readonly string[])[]=[],maxBytes=10000,purpose?:string){
 const {selected:eligible,input}=selectModelEvidence(question,evidence,requiredGroups,maxBytes,purpose);
 if(!eligible.length||requiredGroups.some(group=>!group.some(id=>eligible.some(e=>e.id===id))))return {status:"INSUFFICIENT_EVIDENCE" as const,statements:[]};
 let result:unknown;try{result=await model(input)}catch{return {status:"MODEL_UNAVAILABLE" as const,statements:[]}}
 const statements=validateSynthesis(result,eligible);
 if(!statements||requiredGroups.some(group=>!statements.some(s=>s.citations.some(c=>group.includes(c.evidenceId)))))return {status:"CITATION_VALIDATION_FAILED" as const,statements:[]};
 return {status:"DRAFT_AI" as const,statements};
}
