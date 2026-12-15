import {normalizeSearchText,parseReference,prepareSearchQuery} from "./search-query";
import {searchIndex} from "./scripture-index";
/** Exact remembered wording inside a question. Does not guess paraphrases or remove negation. */
export function publicQuoteReferences(query:string){
 if(parseReference(query)||!prepareSearchQuery(query))return [];
 const quoted=[...query.matchAll(/[«“"]([^»”"]{8,160})[»”"]/gu)].map(m=>m[1]);
 const normalized=normalizeSearchText(query);
 const tail=normalized.match(/^(?:что знач(?:ит|ат)|что означает|как понять|что означают) (?:слова |выражение |фраза )?(.+)$/u)?.[1];
 const candidates=quoted.length?quoted:tail?[tail]:!query.includes("?")?[normalized]:[];
 for(const phrase of candidates){
  const q=prepareSearchQuery(phrase);
  if(!q||q.terms.filter(t=>t.length>=4).length<2||q.phrase.length<10)continue;
  const needle=" "+q.phrase+" ";
  const matches=searchIndex(phrase,24).filter(v=>(" "+normalizeSearchText(v.text)+" ").includes(needle)).map(v=>v.osis);
  if(matches.length)return matches.slice(0,4);
 }
 return [];
}
