import test from "node:test";
import assert from "node:assert/strict";
import {compileResearchContext,readResearchContext,fuseReferences,explicitReferences,topicMatches} from "../lib/research-context";
import {contextualResearch} from "../lib/contextual-research";
import {scriptureTopics} from "../lib/scripture-topics";
import {externalCommentaryForVerse} from "../lib/external-commentary";
const fresh={purpose:"auto" as const,previousReferences:[]};
const prior={purpose:"auto" as const,previousReferences:["John.5.4","John.5.7"]};
const cases=[
 ["Почему в Вифезде исцелялся только первый?","John.5.4"],
 ["Как изменить мышление?","Rom.12.2"],
 ["Как бороться со злыми мыслями?","Luke.6.45"],
 ["Как любить врагов?","Matt.5.44"],
 ["Сколько раз нужно прощать обиды?","Matt.18.22"],
 ["Помоги моему неверию","Mark.9.24"],
 ["Почему Бог допускает зло?","John.16.33"],
 ["Как молиться?","Matt.6.9"],
 ["Не является ли иконопочитание идолопоклонством?","John.1.18"],
 ["Кто думает, что знает","1Cor.8.2"],
 ["Пост в среду","Matt.6.16"],
 ["Плоды Духа","Gal.5.22"],
 ["Страх будущего","Matt.6.34"],
 ["Не судите","Matt.7.1"],
 ["Блудный сын","Luke.15.20"],
 ["Любовь не завидует","1Cor.13.4"],
 ["Что такое смирение?","Phil.2.3"],
 ["Старое вино лучше","Luke.5.39"],
 ["Воскресение мертвых","1Cor.15.20"],
 ["Что такое Троица?","Matt.28.19"],
] as const;
for(const [query,expected] of cases)test("topic retrieval: "+query,()=>{
 const plan=compileResearchContext(query,fresh);
 assert.ok(plan.references.slice(0,5).includes(expected),JSON.stringify(plan));
 assert.ok(!plan.usedHistory);
});
test("session context is bounded, explicit, resettable and isolated from new topics",()=>{
 assert.equal(readResearchContext({purpose:"auto",previousReferences:["John.5.4"],religion:"x"}),null);
 assert.equal(readResearchContext({purpose:"auto",previousReferences:["https://evil.invalid"]}),null);
 assert.equal(readResearchContext({purpose:"auto",previousReferences:Array(6).fill("John.5.4")}),null);
 assert.equal(readResearchContext({purpose:"auto",previousReferences:["John.5.4","John.5.4"]})?.previousReferences.length,1);
 for(const q of ["Почему?","Что это значит?","А толкования?"]){
  const plan=compileResearchContext(q,prior);assert.equal(plan.usedHistory,true,q);assert.equal(plan.references[0],"John.5.4");
 }
 for(const q of ["Коран 4:171","Мф 5:44","Как молиться?","Купить автомобиль","Что такое новый холодильник?","Почему телефон греется?","Зачем нужны налоги?"]){
  const plan=compileResearchContext(q,prior);assert.equal(plan.usedHistory,false,q);assert.ok(!plan.references.includes("John.5.4"),q);
 }
 assert.equal(compileResearchContext("Почему?",fresh).usedHistory,false);
 assert.equal(compileResearchContext("Ин 5:4",{...fresh,purpose:"comparison"}).purposeSource,"USER_SELECTED");
});
test("rank fusion prioritizes consensus; explicit range stays ordered",()=>{
 assert.deepEqual(explicitReferences("Ин 5:3–5"),["John.5.3","John.5.4","John.5.5"]);
 assert.equal(fuseReferences([["John.5.3","John.5.4"],["John.5.4","John.5.7"]])[0],"John.5.4");
 assert.ok(scriptureTopics.every(t=>t.refs.every(r=>!!externalCommentaryForVerse(r))));
});
test("contextual research resolves a follow-up and does not fabricate missing verses",async()=>{
 const empty={verses:[],questions:[],claims:[],fragments:[]};
 const called:string[]=[];
 const provider=async(osis:string)=>{called.push(osis);return {osis,url:externalCommentaryForVerse(osis)!.url,status:"LINK_ONLY" as const,authors:[],evidence:[]}};
 const result=await contextualResearch("Почему?",prior,"compact",provider,async()=>empty);
 assert.equal(result?.context.usedHistory,true);
 assert.deepEqual(called,["John.5.4"]);
 assert.deepEqual(result?.evidence,[]);
 assert.equal(result?.evidenceStatus,"INSUFFICIENT_EVIDENCE");
 called.length=0;
 const islam=await contextualResearch("Коран 4:171",prior,"compact",provider,async()=>{throw Error("must not query Bible")});
 assert.equal(islam?.context.scope,"COMPARATIVE_REFERENCE");assert.equal(called.length,0);assert.equal(islam?.evidence[0].kind,"QURAN_TEXT");
});
