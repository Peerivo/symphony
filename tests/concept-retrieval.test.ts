import test from "node:test";
import assert from "node:assert/strict";
import {concepts} from "../lib/scripture-concepts";
import {matchConcepts,conceptReferences,rankCandidates,retrieveScripture} from "../lib/concept-retrieval";
import {compileResearchContext} from "../lib/research-context";
import {indexedVerse,synodalEdition} from "../lib/scripture-index";
import {verifiedSemanticRanks} from "../lib/semantic-rank";
import {contextualResearch} from "../lib/contextual-research";
import {externalCommentaryForVerse} from "../lib/external-commentary";
const fresh={purpose:"auto" as const,previousReferences:[]};
test("concept graph has unique nodes, existing Bible references and valid edges",()=>{
 const ids=new Set(concepts.map(c=>c.id));assert.equal(ids.size,concepts.length);
 for(const c of concepts){assert.ok(c.refs.every(r=>!!indexedVerse(r)));assert.ok(c.related.every(r=>ids.has(r)));assert.ok(c.phrases.length>=4);}
 const match=matchConcepts("Хочется отплатить своему обидчику");
 assert.equal(match[0]?.id,"revenge");
 assert.ok(conceptReferences(match).adjacent.includes("Eph.4.32"));
});
test("context, explicit addresses, quotation and comparative references have precedence",()=>{
 assert.equal(retrieveScripture("познайте истину и истина").references[0],"John.8.32");
 assert.equal(retrieveScripture("Ин 5:4").references[0],"John.5.4");
 assert.equal(retrieveScripture("Ин 5:1–12").verses.length,12);
 assert.deepEqual(retrieveScripture("Почему?",{...fresh,previousReferences:["John.5.4"]}).references,["John.5.4"]);
 assert.deepEqual(retrieveScripture("Коран 4:171",{...fresh,previousReferences:["John.5.4"]}).references,[]);
 for(const q of ["ремонт двигателя автомобиля","прогноз погоды","несуществующееабракадабра"])assert.equal(matchConcepts(q).length,0);
});
test("verified model rank contract rejects mismatched edition and fabricated candidates",()=>{
 const valid={modelId:"synthetic-test",sourceSha256:synodalEdition.sha256,candidates:[{osis:"Luke.6.26",score:.7},{osis:"John.5.44",score:.9}]};
 assert.deepEqual(verifiedSemanticRanks(valid),["John.5.44","Luke.6.26"]);
 for(const raw of [null,{...valid,sourceSha256:"wrong"},{...valid,candidates:[{osis:"John.999.999",score:.8}]},{...valid,candidates:[{osis:"John.5.44",score:NaN}]},{...valid,candidates:[{osis:"John.5.44",score:2}]},{...valid,candidates:[valid.candidates[0],valid.candidates[0]]}])assert.equal(verifiedSemanticRanks(raw),null);
 assert.deepEqual(rankCandidates(compileResearchContext("неизвестное слово",fresh),[],[],[],12,null,valid),["John.5.44","Luke.6.26"]);
 assert.deepEqual(rankCandidates(compileResearchContext("Ин 5:4",fresh),[],[],[],12,null,valid),["John.5.4"]);
});
test("contextual research retrieves actual text, not concept paraphrase",async()=>{
 const provider=async(osis:string)=>({osis,url:externalCommentaryForVerse(osis)!.url,status:"LINK_ONLY" as const,authors:[],evidence:[]});
 const empty={verses:[],questions:[],claims:[],fragments:[]};
 const result=await contextualResearch("Мне хочется отплатить своему обидчику",fresh,"compact",provider,async()=>empty,true);
 assert.equal(result?.context.concepts[0]?.id,"revenge");
 assert.equal(result?.context.references[0],"Rom.12.19");
 assert.equal(result?.azbyka.pages[0]?.osis,"Rom.12.19");
 assert.equal(result?.evidence[0]?.text,indexedVerse("Rom.12.19")?.text);
});

test("natural-language search and portable skill share ranked candidates",async()=>{
 const {scriptureSkill}=await import("../lib/scripture-skill");
 const empty={verses:[],questions:[],claims:[],fragments:[]};
 for(const [query,expected] of [
  ["Почему Бог меня оставил?","Matt.27.46"],
  ["Зачем молиться, если Бог и так всё знает?","Matt.6.8"],
  ["Почему христиане поклоняются иконам?","John.1.14"],
  ["Если причащаюсь тела и крови, это каннибализм?","John.6.53"],
 ]){
  const ranked=retrieveScripture(query).references;
  assert.ok(ranked.slice(0,5).includes(expected),query);
  const skill=await scriptureSkill({query,maxBytes:10000});
  const pack=await contextualResearch(query,fresh,"standard",async()=>null,async()=>empty,true);
  assert.deepEqual(skill.references,ranked);
  assert.deepEqual(pack?.context.references,ranked);
  assert.ok(skill.evidence.some(e=>e.osis===expected),query);
  assert.ok(pack?.evidence.some(e=>e.osis===expected),query);
 }
});
