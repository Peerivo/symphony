import {indexedAddresses,indexedVerse} from "./scripture-index";
import {buildLexicon,stem} from "./scripture-lexicon";
import {normalizeSearchText,prepareSearchQuery} from "./search-query";
type Window={refs:string[];text:string};
let cache:{windows:Window[];lex:ReturnType<typeof buildLexicon>}|undefined;
export function passageWindows(){
 if(cache)return cache;
 const chapters=new Map<string,string[]>();
 for(const ref of indexedAddresses()){const ch=ref.split(".").slice(0,2).join(".");const a=chapters.get(ch)??[];a.push(ref);chapters.set(ch,a);}
 const windows:Window[]=[];
 for(const a of chapters.values())for(let i=0;i<a.length;i+=3){
  const refs=a.slice(i,i+6);
  windows.push({refs,text:refs.map(r=>indexedVerse(r)!.text).join(" ")});
 }
 return cache={windows,lex:buildLexicon(windows.map(w=>w.text),"derived-six-verse-windows-v1")};
}
export function searchPassages(query:string,limit=20){
 const q=prepareSearchQuery(query);if(!q||q.reference)return [];
 const {windows,lex}=passageWindows(),scores=new Map<number,number>(),hits=new Map<number,number>();
 const terms=[...new Set(q.terms.map(stem))];
 for(const t of terms){const list=Object.hasOwn(lex.postings,t)?lex.postings[t]:undefined;if(!list)continue;
  const idf=Math.log(1+(windows.length-list.length/2+.5)/(list.length/2+.5));
  for(let i=0;i<list.length;i+=2){const n=list[i],tf=list[i+1];scores.set(n,(scores.get(n)??0)+idf*tf*2.2/(tf+1.2*(.25+.75*lex.lengths[n]/lex.avg)));hits.set(n,(hits.get(n)??0)+1);}
 }
 const ranked=[...scores].filter(([i])=>(hits.get(i)??0)>=Math.min(2,terms.length)).sort((a,b)=>b[1]-a[1]||a[0]-b[0]).slice(0,Math.min(30,limit));
 const out:string[]=[];
 for(const [i] of ranked){
  const refs=windows[i].refs.map(r=>({r,n:normalizeSearchText(indexedVerse(r)!.text).split(" ").map(stem).filter(t=>terms.includes(t)).length})).sort((a,b)=>b.n-a.n);
  for(const x of refs.slice(0,2))if(x.n&&!out.includes(x.r))out.push(x.r);
 }
 return out.slice(0,limit);
}
