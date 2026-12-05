import {normalizeSearchText} from "./search-query";
import {compileResearchContext,type ResearchContext} from "./research-context";
export type DialogueGoal="reference"|"exegesis"|"comparison"|"practical"|"apologetics"|"historical";
export function dialogueGoal(query:string,context:ResearchContext):DialogueGoal{
 const q=normalizeSearchText(query);
 if(context.purpose!=="auto")return context.purpose;
 if(/(?:сравн|отличи|различи|расхожд)/u.test(q))return "comparison";
 if(/(?:возражен|упрек|как ответить|как объяснить|обвиня|идолопоклон)/u.test(q))return "apologetics";
 if(/(?:что делать|как поступ|как справиться|как перестать|как научиться|как простить)/u.test(q))return "practical";
 if(/(?:истори|когда возник|кто написал|в каком веке)/u.test(q))return "historical";
 return compileResearchContext(query,context).purpose;
}
export const draftingRules=[
 "Отвечай на русском, на поставленный вопрос. Не приписывай человеку вероисповедание, скрытые мотивы или психологические свойства.",
 "Объясняй православное понимание открыто: «В православной традиции…». При сравнении точно представляй обе традиции и различай их; не скрывай существенных расхождений. Если источников одной стороны нет, явно укажи недостаточность материалов; не придумывай её позицию.",
 "Начни с понятного общего вопроса, если он действительно уместен. Не используй скрытое воздействие, давление или подбор аргументов для обращения человека на основании его религии.",
 "Стихи и цитаты только из возвращенного evidence. Различай Писание, толкование, соборное учение и собственный вывод. Ссылка не подтверждает содержание непрочитанного источника.",
 "Не выдавай предположение за установленный смысл. Если доказательств мало, скажи об этом и предложи уточнить вопрос или открыть источник."
] as const;
