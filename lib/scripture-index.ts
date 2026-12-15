import {assertCanonicalCollection} from "./scripture-canon";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {normalizeSearchText,prepareSearchQuery} from "./search-query";
import {stem,type buildLexicon} from "./scripture-lexicon";
import type {Evidence} from "./research";
export const synodalEdition={
 id:"midvash-synodal-9586bd82",title:"Синодальный перевод · midvash/eBible (66 книг)",
 revision:"9586bd8228a747962df1ee8692730422fb7eb2ec",
 sha256:"553df7df63cff838fabac65b480aaf1a07ad59d536c14c140c93e1b29d801bb4",
 url:"https://github.com/midvash/bible-data/tree/9586bd8228a747962df1ee8692730422fb7eb2ec/versions/ru/synodal",
 rights:"https://github.com/midvash/bible-data/blob/9586bd8228a747962df1ee8692730422fb7eb2ec/SOURCES.md",
 lexiconSha256:"be16f2d95f7599151c625e381089049cc10567adaee77acd2043f923a0ad0c4a",
 books:66,chapters:1189,verses:31169
} as const;
type Verse={osis:string;book:string;chapter:number;number:number;text:string};
type Index={rows:Verse[];byId:Map<string,Verse>};
type Lexicon=ReturnType<typeof buildLexicon>;
let cached:Index|undefined,lexicon:Lexicon|undefined;
function getIndex():Index{
 if(cached)return cached;
 const raw=readFileSync(join(process.cwd(),"fixtures/sources/synodal/synodal.json"));
 if(createHash("sha256").update(raw).digest("hex")!==synodalEdition.sha256)throw Error("synodal_checksum");
 const data=JSON.parse(raw.toString("utf8"));
 if(data.version!=="synodal"||data.license!=="public-domain"||data.books.length!==66)throw Error("synodal_identity");
 assertCanonicalCollection(data.books);
 const rows:Verse[]=[],byId=new Map<string,Verse>();
 let chapters=0;
 for(const book of data.books)for(const [chapterIndex,chapter] of book.chapters.entries()){
  if(chapter.chapter!==chapterIndex+1||!chapter.verses.length)throw Error("synodal_chapter_sequence");
  chapters++;
  for(const [verseIndex,verse] of chapter.verses.entries()){
   if(verse.number!==verseIndex+1)throw Error("synodal_verse_sequence");
   const osis=book.book+"."+chapter.chapter+"."+verse.number;
   if(byId.has(osis)||!verse.text?.trim())throw Error("synodal_invalid");
   const row={osis,book:book.book,chapter:chapter.chapter,number:verse.number,text:verse.text};
   rows.push(row);byId.set(osis,row);
  }
 }
 if(rows.length!==synodalEdition.verses||chapters!==synodalEdition.chapters)throw Error("synodal_count");
 return cached={rows,byId};
}
function getLexicon():Lexicon{
 if(lexicon)return lexicon;
 const raw=readFileSync(join(process.cwd(),"fixtures/sources/synodal/lexicon.json"));
 if(createHash("sha256").update(raw).digest("hex")!==synodalEdition.lexiconSha256)throw Error("synodal_lexicon_checksum");
 const x=JSON.parse(raw.toString("utf8")) as Lexicon;
 if(x.version!==1||x.sourceSha256!==synodalEdition.sha256||x.lengths.length!==synodalEdition.verses||!Number.isFinite(x.avg)||x.avg<=0)throw Error("synodal_lexicon_identity");
 return lexicon=x;
}
export function indexedVerse(osis:string){return getIndex().byId.get(osis)??null}
export function indexedChapter(book:string,chapter:number){return getIndex().rows.filter(v=>v.book===book&&v.chapter===chapter)}
export function indexedBooks(){const counts=new Map<string,number>();for(const v of getIndex().rows)counts.set(v.book,Math.max(counts.get(v.book)??0,v.chapter));return [...counts].map(([book,chapters])=>({book,chapters}))}
export function searchIndex(query:string,limit=12):Verse[]{
 const q=prepareSearchQuery(query);if(!q)return [];
 const ix=getIndex(),cap=Math.min(24,Math.max(1,Math.floor(limit)));
 if(q.reference){const r=q.reference;return Array.from({length:Math.min(cap,r.endVerse-r.verse+1)},(_,i)=>ix.byId.get(r.book+"."+r.chapter+"."+(r.verse+i))).filter((v):v is Verse=>!!v)}
 const lex=getLexicon();
 const scores=new Map<number,number>(),matches=new Map<number,number>(),terms=[...new Set(q.terms.map(stem))];
 for(const t of terms){const list=Object.hasOwn(lex.postings,t)?lex.postings[t]:undefined;if(!list)continue;
  const df=list.length/2,idf=Math.log(1+(ix.rows.length-df+.5)/(df+.5));
  for(let i=0;i<list.length;i+=2){const index=list[i],count=list[i+1];const norm=1.2*(.25+.75*lex.lengths[index]/lex.avg);scores.set(index,(scores.get(index)??0)+idf*count*2.2/(count+norm));matches.set(index,(matches.get(index)??0)+1)}
 }
 return [...scores].filter(([i])=>(matches.get(i)??0)>=Math.min(2,terms.length)).map(([i,score])=>({i,score:score+(q.phrase.length>=8&&normalizeSearchText(ix.rows[i].text).includes(q.phrase)?20:0)})).sort((a,b)=>b.score-a.score||a.i-b.i).slice(0,cap).map(x=>ix.rows[x.i]);
}
export function indexedEvidence(osis:string):Evidence|null{
 const v=indexedVerse(osis);if(!v)return null;
 return {id:"synodal:"+osis,kind:"SCRIPTURE",text:v.text,truncated:false,source:"Синодальный перевод (индекс 66 книг)",url:synodalEdition.url,locator:osis,osis,edition:synodalEdition.title,language:"ru",checksum:"sha256:"+synodalEdition.sha256,rightsEvidence:synodalEdition.rights,modelEligible:true};
}

// Sparse TF-IDF cosine over the existing precomputed verse-by-term matrix.
// This is a vector retrieval baseline, not a neural embedding model.
let vectorNorms:Float64Array|undefined;
export function searchSparseVectors(query:string,limit=12):Verse[]{
 const q=prepareSearchQuery(query);if(!q)return [];
 if(q.reference)return searchIndex(query,limit);
 const ix=getIndex(),lex=getLexicon(),n=ix.rows.length;
 const idf=(df:number)=>Math.log(1+(n-df+.5)/(df+.5));
 if(!vectorNorms){
  const norms=new Float64Array(n);
  for(const list of Object.values(lex.postings)){
   const weight=idf(list.length/2);
   for(let i=0;i<list.length;i+=2){const w=(1+Math.log(list[i+1]))*weight;norms[list[i]]+=w*w}
  }
  for(let i=0;i<n;i++)norms[i]=Math.sqrt(norms[i]);
  vectorNorms=norms;
 }
 const dots=new Map<number,number>(),matches=new Map<number,number>();
 const terms=[...new Set(q.terms.map(stem))];
 let qnorm=0;
 for(const t of terms){
  const list=Object.hasOwn(lex.postings,t)?lex.postings[t]:undefined;if(!list)continue;
  const w=idf(list.length/2);qnorm+=w*w;
  for(let i=0;i<list.length;i+=2){const id=list[i];dots.set(id,(dots.get(id)??0)+(1+Math.log(list[i+1]))*w*w);matches.set(id,(matches.get(id)??0)+1)}
 }
 if(!qnorm)return [];
 return [...dots].filter(([i])=>vectorNorms![i]>0&&(matches.get(i)??0)>=Math.min(2,terms.length))
 .map(([i,d])=>({i,score:d/(Math.sqrt(qnorm)*vectorNorms![i])}))
 .sort((a,b)=>b.score-a.score||a.i-b.i).slice(0,Math.min(24,Math.max(1,Math.floor(limit)))).map(x=>ix.rows[x.i]);
}
export function indexedAddresses(){return getIndex().rows.map(v=>v.osis)}

// Experimental recall route: rare matching terms can survive even when other
// question words are absent from the source vocabulary. No fixture labels.
export function searchRareTerms(query:string,limit=100):Verse[]{
 const q=prepareSearchQuery(query);if(!q)return [];
 if(q.reference)return searchIndex(query,limit);
 const ix=getIndex(),lex=getLexicon(),n=ix.rows.length;
 const scores=new Map<number,number>(),matched=new Map<number,number>(),rare=new Map<number,number>();
 const terms=[...new Set(q.terms.map(stem))];
 for(const t of terms){
  const list=Object.hasOwn(lex.postings,t)?lex.postings[t]:undefined;if(!list)continue;
  const df=list.length/2,idf=Math.log(1+(n-df+.5)/(df+.5));
  for(let i=0;i<list.length;i+=2){
   const id=list[i],tf=list[i+1],norm=1.2*(.25+.75*lex.lengths[id]/lex.avg);
   scores.set(id,(scores.get(id)??0)+idf*tf*2.2/(tf+norm));
   matched.set(id,(matched.get(id)??0)+1);
   rare.set(id,Math.max(rare.get(id)??0,idf));
  }
 }
 return [...scores].filter(([i])=>(matched.get(i)??0)>=2||(rare.get(i)??0)>=4.5||terms.length===1)
 .map(([i,v])=>({i,score:v*(1+.12*((matched.get(i)??1)-1))})).sort((a,b)=>b.score-a.score||a.i-b.i)
 .slice(0,Math.min(200,Math.max(1,Math.floor(limit)))).map(x=>ix.rows[x.i]);
}
