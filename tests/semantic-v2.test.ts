import test from "node:test";
import assert from "node:assert/strict";
import {mergeSemantic,semanticPublicSearch} from "../lib/semantic-search";
import {publicSearch} from "../lib/public-search";
const enabled={SYMPHONY_LOCAL_VECTORS:"true"};
const alcohol="Q-e52fefc18e3d1cff83d4bde2";
function rank(editorial:string|null,refs:string[]=[],exact=false){
 return {questions:[{editorial,refs,exact,score:.97}],verses:[],contextual:[],fathers:[]};
}
test("exact verse, local draft, quotation and disabled mode bypass the vector backend",async()=>{
 let calls=0;
 const remote=async()=>{calls++;return Response.json({})};
 for(const q of ["Ин. 3:16","Пить алкоголь до 18 грех?","Как читать Псалтирь?","Ибо так возлюбил Бог мир"]){
   const b=publicSearch(q)!;
   assert.ok(b.answer||b.mode==="REFERENCE"||b.retrievalStatus==="EXACT_QUOTE",q);
   assert.deepEqual(await semanticPublicSearch(q,enabled,remote),b);
 }
 await semanticPublicSearch("Как стать лучше?",{},remote);
 assert.equal(calls,0);
});
test("editorial result requires a matching question, similar questions get navigation only",async()=>{
 const q="Можно ли подростку употреблять спиртное?";
 const r=await semanticPublicSearch(q,enabled,async(url,init)=>{
   assert.equal(url,"http://127.0.0.1:3567/rank");
   assert.deepEqual(JSON.parse(String(init?.body)),{q});
   return Response.json(rank(alcohol));
 });
 assert.equal(r?.relatedQuestion?.id,alcohol);
 assert.equal(r?.answer,null);
 assert.ok(r?.scripture.some(v=>v.osis==="Eph.5.18"));
 const actual=publicSearch(r!.relatedQuestion!.question)!;
 assert.equal(actual.answer?.status,"EDITORIAL_DRAFT");
 assert.ok(actual.scripture.some(x=>x.osis==="1Tim.5.23"));
 for(const different of ["Можно ли взрослому пить вино?","Можно ли пить вино в пост?","Можно ли подростку смотреть кино?"]){
   const other=mergeSemantic(publicSearch(different)!,rank(alcohol));
   assert.notEqual(other.relatedQuestion?.id,alcohol);
   assert.notEqual(other.answer?.question,actual.query);
 }
});
test("private corpus provides local citation candidates only, with no draft disclosure",()=>{
 const base=publicSearch("Как научиться прощению ближних?")!;
 const r=mergeSemantic(base,{...rank(null,["Matt.5.44","Fake.1.1","John.99.11"],true),answer:"HIDDEN_MARKER",question:"PRIVATE_TEXT",
   fathers:[["feofan1881-256",.88],["feofan1881-256",.87],["feofan1881-99999",.9]]});
 assert.equal(r.semantic,"ARCHIVE");
 assert.equal(r.answer,null);
 assert.equal(r.scripture[0].osis,"Matt.5.44");
 assert.doesNotMatch(JSON.stringify(r),/HIDDEN_MARKER|PRIVATE_TEXT|Fake\.1|John\.99|feofan1881-99999/);
 const ids=[...r.vectorReadings,...r.directFeofan,...r.summaryCandidates].map(x=>x.id);
 assert.equal(new Set(ids).size,ids.length);
 assert.ok(r.vectorReadings.every(x=>x.linkedLabels.length===0));
});
test("failure, weak signals and invalid vectors preserve local search",async()=>{
 const q="несуществующееабракадабра",base=publicSearch(q)!;
 for(const fetcher of [async()=>{throw Error("down")},async()=>Response.json({}, {status:503}),async()=>Response.json({verses:[["Gen.1.1",2]]})]){
   assert.deepEqual(await semanticPublicSearch(q,enabled,fetcher),base);
 }
 assert.equal(mergeSemantic(base,{...rank(null),questions:[],verses:[["Gen.1.1",.2]],contextual:[["Gen.1.1",.83]]}),base);
});
test("an exact archive match keeps all six confirmed citations ahead of lexical results",()=>{
 const q="Достаточно ли дел милосердия для спасения?";
 const refs=["Eph.2.8","Gal.2.16","Rom.3.20","Jas.2.17","Jas.2.26","Matt.25.40"];
 const merged=mergeSemantic(publicSearch(q)!,rank(null,refs,true));
 assert.deepEqual(merged.scripture.slice(0,6).map(v=>v.osis),refs);
 assert.equal(merged.answer,null);
});
test("weak single-model matches cannot dilute a sourced answer; corroborated verses survive",()=>{
 const base=publicSearch("Когда нужна исповедь?")!;
 const r=mergeSemantic(base,{...rank(null,["Jas.5.16","1John.1.9"],true),
   contextual:[["2Chr.8.13",.844],["Ps.31.5",.84]],verses:[["Ps.31.5",.67]]});
 assert.deepEqual(r.scripture.map(v=>v.osis),["Jas.5.16","1John.1.9","Ps.31.5"]);
});
test("unsupported fare questions do not return a verse about buying property",()=>{
 const q="Сколько стоит билет на поезд?";
 const r=mergeSemantic(publicSearch(q)!,{...rank(null),questions:[],contextual:[["Num.31.45",.79]]});
 assert.equal(r.status,"NO_MATCH");
});
