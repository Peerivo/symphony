import {readFileSync} from "node:fs";
import {join} from "node:path";
import {publicSearch,type PublicResult} from "./public-search";
import {IntakeError} from "./intake";

export const consentVersion="selection-1";
export function generalQuestion(input:string){
 const q=input.trim().replace(/ +/g," ");
 if(q.length<10||q.length>155||!/^[А-Яа-яЁё ,«»—–-]+\?$/u.test(q))return null;
 // Reject personal stories and identifying content, even after consent.
 if(!/^(как|зачем|кто|почему|для чего|можно ли|что|когда|где|есть ли|грех ли|нужно ли|чем|в чём|в чем|сколько) /iu.test(q))return null;
 const words=q.slice(0,-1).split(/[ ,«»—–-]+/u);
 if(words.some(w=>/^(я|мы|вы|ты|он|она|они|его|их|её|ему|ей|сосед|зовут|мне|меня|мо[еёяийю].*|мои.*|нас|нам|наш.*|адрес.*|телефон.*|живу|родился|город.*|улиц.*|фамил.*|имени|лет|доч.*|сын.*|жена|муж|отец|мать|брат|сестра|село|деревня|школ.*|работаю)$/iu.test(w)))return null;
 if(words.slice(1).some(w=>/^[А-ЯЁ]/u.test(w)&&!/^(Бог[ауе]?|Богом|Господь|Господа|Христос|Христа|Христу|Иисус|Иисуса|Писани[еяию]|Библи[ияю]|Церков[ьи]|Евангели[еяию]|Псалтир[ьи]|Причасти[еяию]|Пасх[аеу]|Божи[йяе])$/u.test(w)))return null;
 return q;
}
export function channelMaterial(result:PublicResult,text:string,used?:string[]){
 const verses=result.scripture.filter(v=>v.osis&&(!used||used.includes(v.id))).slice(0,7)
   .map(v=>({label:v.label,url:v.verseUrl}));
 if(!verses.length||!text.trim())return null;
 const matched=(label:string)=>verses.some(v=>v.label===label);
 const father=result.catalogue.find(c=>matched(c.label)&&/свт\.|прп\.|блж\.|сщмч\.|св\./iu.test(c.author));
 const reading=result.directFeofan.find(c=>c.linkedLabels.some(matched));
 return {question:result.answer?.question??result.query,answer:text.trim(),verses,
  father:father?{label:father.author+" · "+father.label,url:father.url}:
   reading?{label:reading.author+" · чтение дня",url:reading.url}:null};
}
export function selection(body:Record<string,unknown>){
 if(Object.keys(body).sort().join(",")!=="agreed,phase,query,version"||body.phase!=="selection"||
   body.agreed!==true||body.version!==consentVersion||typeof body.query!=="string")throw new IntakeError(400,"consent_required");
 const q=body.query;
 const r=publicSearch(q);
 if(!r||r.mode!=="TOPIC"||r.retrievalStatus==="EXACT_QUOTE")throw new IntakeError(400,"question_invalid");
 if(r.answer){
   const item=channelMaterial(r,r.answer.text);
   if(item&&item.question===q)return {version:consentVersion,item};
   throw new IntakeError(400,"canonical_required");
 }
 const question=generalQuestion(q);
 if(!question)throw new IntakeError(400,"general_only");
 return {version:consentVersion,item:{question}};
}
export async function nominate(body:Record<string,unknown>){
 if(process.env.SYMPHONY_CHANNEL_INTAKE!=="true"||!process.env.CREDENTIALS_DIRECTORY)throw new IntakeError(503,"offline");
 const proposal=selection(body);
 const token=readFileSync(join(process.env.CREDENTIALS_DIRECTORY,"selection-key"),"utf8").trim();
 const res=await fetch("http://127.0.0.1:3568/select",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+token},
    body:JSON.stringify(proposal),signal:AbortSignal.timeout(3000),cache:"no-store",redirect:"error"});
 if(res.status!==202)throw new IntakeError(res.status===429?429:503,"unavailable");
 return Response.json({accepted:true},{status:202,headers:{"cache-control":"no-store"}});
}
