import {normalizeSearchText} from "./search-query";
export function stem(word:string){
 if(!/^[а-я]{5,}$/u.test(word))return word;
 const value=word.replace(/(?:айте|яйте|аете|яете|ите|ете|иями|ями|ами|ого|ему|ому|ыми|ими|ая|яя|ое|ее|ые|ие|ую|юю|ов|ев|ам|ям|ах|ях|ом|ем|ой|ей|ы|и|а|я|у|ю|е|о)$/u,"");
 return value.length>=4?value:word;
}
export function buildLexicon(texts:readonly string[],sourceSha256:string){
 const postings=new Map<string,number[]>(),lengths:number[]=[];let total=0;
 for(const [index,text] of texts.entries()){
  const tokens=normalizeSearchText(text).split(" ").filter(t=>t.length>=2).map(stem),counts=new Map<string,number>();
  lengths.push(tokens.length);total+=tokens.length;
  for(const t of tokens)counts.set(t,(counts.get(t)??0)+1);
  for(const [t,count] of counts){let list=postings.get(t);if(!list)postings.set(t,list=[]);list.push(index,count)}
 }
 return {version:1,sourceSha256,lengths,avg:total/texts.length,postings:Object.fromEntries(postings)};
}
