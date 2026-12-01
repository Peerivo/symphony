import {buildLexicon} from "../lib/scripture-lexicon";
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {indexedVerse,indexedChapter,indexedBooks,searchIndex,indexedEvidence,synodalEdition} from "../lib/scripture-index";
import {contextualResearch} from "../lib/contextual-research";
import {researchTopic} from "../lib/topic-research";
import {externalCommentaryForVerse} from "../lib/external-commentary";
test("pinned edition preserves all 31169 addresses and source bytes, separate from seed",()=>{
 const raw=readFileSync("fixtures/sources/synodal/synodal.json");
 assert.equal(createHash("sha256").update(raw).digest("hex"),synodalEdition.sha256);
 const data=JSON.parse(raw.toString("utf8"));let count=0,chapters=0;
 for(const b of data.books)for(const c of b.chapters){chapters++;
  for(const v of c.verses){count++;assert.equal(indexedVerse(b.book+"."+c.chapter+"."+v.number)?.text,v.text)}
 }
 assert.equal(count,31169);assert.equal(chapters,1189);assert.equal(indexedBooks().length,66);
 assert.equal(indexedVerse("John.999.999"),null);
 assert.ok(indexedChapter("John",5).length>40);
 const seed=JSON.parse(readFileSync("fixtures/ingestion/legal-seed-russyn.json","utf8"));
 const differences=seed.works.flatMap((w:any)=>w.passages).filter((v:any)=>indexedVerse(v.verse.osis)?.text!==v.text);
 assert.deepEqual(differences.map((v:any)=>v.verse.osis),["Ps.22.1"]);
 assert.equal(indexedVerse("Ps.22.1")?.text,"Псалом Давида. "+differences[0].text);
});
const quotes=[
 ["старое вино лучше","Luke.5.39"],["в начале было слово","John.1.1"],
 ["не заботьтесь о завтрашнем дне","Matt.6.34"],["любите врагов ваших","Matt.5.44"],
 ["возмущал воду","John.5.4"],["кто думает что он знает","1Cor.8.2"],
 ["преобразуйтесь обновлением ума","Rom.12.2"],["блаженны миротворцы","Matt.5.9"],
 ["познайте истину и истина","John.8.32"],["вера без дел мертва","Jas.2.26"]
] as const;
for(const [q,expected] of quotes)test("index quotation: "+q,()=>assert.ok(searchIndex(q,5).some(v=>v.osis===expected),JSON.stringify(searchIndex(q,5).map(v=>v.osis))));
test("precomputed lexicon reproduces exactly from pinned source",()=>{
 const raw=readFileSync("fixtures/sources/synodal/lexicon.json");
 assert.equal(createHash("sha256").update(raw).digest("hex"),synodalEdition.lexiconSha256);
 const data=JSON.parse(readFileSync("fixtures/sources/synodal/synodal.json","utf8"));
 const texts=data.books.flatMap((b:any)=>b.chapters.flatMap((c:any)=>c.verses.map((v:any)=>v.text)));
 assert.equal(JSON.stringify(buildLexicon(texts,synodalEdition.sha256))+"\n",raw.toString("utf8"));
});
test("exact ranges, no nonexistent references, bounded lexical results",()=>{
 assert.deepEqual(searchIndex("Ин 5:3–5").map(v=>v.osis),["John.5.3","John.5.4","John.5.5"]);
 assert.deepEqual(searchIndex("Ин 99:1"),[]);
 assert.deepEqual(searchIndex("несуществующееабракадабра"),[]);
 assert.ok(searchIndex("любовь",100).length<=24);
 assert.equal(indexedEvidence("John.5.4")?.modelEligible,true);
});
const empty={verses:[],questions:[],claims:[],fragments:[]};
test("context engine retrieves exact text from local index even if graph is unavailable",async()=>{
 const calls:string[]=[];
 const provider=async(osis:string)=>{calls.push(osis);return {osis,url:externalCommentaryForVerse(osis)!.url,status:"LINK_ONLY" as const,authors:[],evidence:[]}};
 const result=await contextualResearch("Почему в Вифезде исцелялся только первый?",{purpose:"auto",previousReferences:[]},"compact",provider,async()=>empty,true);
 assert.equal(result?.context.references[0],"John.5.4");assert.equal(result?.indexStatus,"AVAILABLE");
 assert.equal(result?.evidence[0]?.id,"synodal:John.5.4");assert.deepEqual(calls,["John.5.4"]);
 const quran=await contextualResearch("Коран 4:171",{purpose:"auto",previousReferences:["John.5.4"]},"compact",provider,async()=>empty,true);
 assert.equal(quran?.evidence[0].kind,"QURAN_TEXT");
 assert.equal(calls.length,1);
});
test("comparative topic has Bible index evidence but still no invented hadith or tafsir",async()=>{
 const pack=await researchTopic("compare:christ",async()=>empty,true);
 assert.ok(pack?.traditions.includes("ISLAM"));assert.ok(pack?.traditions.includes("ORTHODOX_CHRISTIANITY"));
 assert.ok(pack?.evidence.some(e=>e.id.startsWith("synodal:")));
 assert.ok(pack?.coverage.some(c=>c.source.kind==="HADITH"&&c.status==="LINK_ONLY"));
});
