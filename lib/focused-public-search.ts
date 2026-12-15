import {normalizeSearchText,parseReference} from "./search-query";
import {indexedVerse} from "./scripture-index";
/** Reviewed retrieval hypotheses for compound practical questions, not a keyword-only match. */
const apostolicRespect={
 id:"apostolic-respect",
 question:"Как относиться к людям, которые не уважают апостолов?",
 aliases:["как относиться к людям которые не уважают апостолов","как относиться к тем кто не уважает апостолов","как поступать с людьми которые отвергают апостолов"],
 facets:[{id:"authority",label:"Авторитет апостольского служения",references:["Luke.10.16","John.13.20"]},{id:"conduct",label:"Отношение к противникам",references:["2Tim.2.24","2Tim.2.25","1Pet.3.15"]}],
 sources:[{author:"Феофилакт Болгарский",title:"Толкование на Второе послание к Тимофею, глава 2",url:"https://azbyka.ru/otechnik/Feofilakt_Bolgarskij/tolkovanie-na-vtoroe-poslanie-k-timofeju/2",reference:"2Tim.2.24",note:"Против бесплодных состязаний; наставление с кротостью."}],
 response:"С любовью к человеку, но без согласия с отрицанием апостольского учения. Христос связывает отношение к Своим посланникам с отношением к Нему Самому (Лк. 10:16). Однако апостол Павел учит не ссориться, а с кротостью наставлять противников (2 Тим. 2:24–25). Объясняйте значение апостольского служения спокойно, не отвечая презрением на презрение. Защищая учение апостолов, не поступайте вопреки их учению."
};
export function focusedPublicIntent(query:string){
 if(parseReference(query)||query.length>300||(query.match(/\?/g)?.length??0)>1)return null;
 const q=normalizeSearchText(query);
 const exact=[apostolicRespect.question,...apostolicRespect.aliases].some(x=>normalizeSearchText(x)===q);
 // Explicit conjunction of action, target, negation and object; no automatic answer on approximate matches.
 const match=/^(?:как (?:относиться|поступать|общаться|вести себя) (?:к|с) (?:людьми|людям|теми|тем|человеком|человеку) (?:которые|который|кто) (?:не уважа(?:ет|ют)|не почита(?:ет|ют)|отверга(?:ет|ют)) апостолов)(?: христовых)?$/u.test(q);
 if(!exact&&!match)return null;
 const references=["Luke.10.16","2Tim.2.24","2Tim.2.25","John.13.20","1Pet.3.15"].filter(r=>!!indexedVerse(r));
 if(references.length!==5)return null;
 return {...apostolicRespect,references,exact};
}
