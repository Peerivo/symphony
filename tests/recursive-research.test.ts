import test from "node:test";
import assert from "node:assert/strict";
import {expandResearch,citedReferences,type Expansion} from "../lib/recursive-research";
import {recursiveResolver} from "../lib/recursive-knowledge";
import {contextualResearch} from "../lib/contextual-research";
import {indexedEvidence} from "../lib/scripture-index";
import type {Evidence} from "../lib/research";
const verse=(r:string)=>indexedEvidence(r)!;
const commentary:Evidence={id:"test-fragment",kind:"SOURCE_FRAGMENT",source:"Test source",locator:"p1",url:"https://example.invalid/",text:"Синтетическая ссылка: Рим. 12:19.",truncated:false,modelEligible:true,osis:"Matt.5.44"};
test("recursive traversal reaches second hop, records parent, rejects cycles and duplicates",async()=>{
 const calls:string[]=[];
 const result=await expandResearch([verse("Matt.5.44")],["Matt.5.44"],"deep",async(r):Promise<Expansion>=>{
  calls.push(r);
  const links=r==="Matt.5.44"?["Rom.12.19"]:r==="Rom.12.19"?["Eph.4.32","Matt.5.44"]:["Rom.12.19"];
  return {evidence:[verse(r)],links:links.map(osis=>({osis,relation:"PUBLISHED_GRAPH"}))};
 });
 assert.deepEqual(calls,["Matt.5.44","Rom.12.19","Eph.4.32"]);
 assert.equal(result.trace.steps[2].level,2);
 assert.equal(result.trace.steps[2].parent,"Rom.12.19");
 assert.equal(result.evidence.length,3);
});
test("compact is unchanged; standard stops at one hop; reject fabricated address and isolate provider error",async()=>{
 const run=async(r:string):Promise<Expansion>=>{
  if(r==="Rom.12.19")throw Error("synthetic outage");
  return {evidence:[verse(r)],links:[{osis:"Rom.12.19",relation:"PUBLISHED_GRAPH"},{osis:"https://evil.invalid",relation:"PUBLISHED_GRAPH"},{osis:"Eph.4.32",relation:"PUBLISHED_GRAPH"}]};
 };
 const compact=await expandResearch([verse("Matt.5.44")],["Matt.5.44"],"compact",async()=>assert.fail("compact"));
 assert.equal(compact.trace.stop,"COMPACT");
 const standard=await expandResearch([],["Matt.5.44"],"standard",run);
 assert.ok(standard.trace.steps.every(x=>x.level<=1));assert.ok(standard.trace.steps.some(x=>x.status==="UNAVAILABLE"));
 assert.ok(standard.evidence.some(x=>x.osis==="Eph.4.32"));
});
test("only admitted complete source citations can generate branches",async()=>{
 assert.deepEqual(citedReferences(commentary).map(x=>x.osis),["Rom.12.19"]);
 for(const e of [{...commentary,modelEligible:false},{...commentary,truncated:true},{...commentary,kind:"ATTRIBUTED_CLAIM" as const}])assert.deepEqual(citedReferences(e),[]);
 const result=await expandResearch([commentary],["Matt.5.44"],"standard",async(r)=>({evidence:[verse(r)],links:[]}));
 assert.equal(result.trace.steps[1].relation,"COMMENTARY_CITATION");
 assert.equal(result.trace.steps[1].sourceId,commentary.id);
});
test("offline resolver uses same-chapter evidence, real text and curated graph",async()=>{
 const r=await recursiveResolver(true,false)("Rom.12.19",new AbortController().signal);
 assert.ok(r.evidence.every(e=>e.osis?.startsWith("Rom.12.")));
 assert.ok(r.links.some(l=>l.relation==="CONCEPT_LINK"));
 assert.equal(r.provider,"INDEX");
 const empty={verses:[],questions:[],claims:[],fragments:[]};
 const pack=await contextualResearch("Как мне относиться к человеку, который меня предал?",{purpose:"auto",previousReferences:[]},"deep",async()=>null,async()=>empty,true);
 assert.ok(pack&&"recursive" in pack&&pack.recursive.steps.length>0);
 assert.ok(pack.evidence.length<=24);assert.equal(new Set(pack.evidence.map(e=>e.id)).size,pack.evidence.length);
});

test("portable skill can opt into bounded local recursive research",async()=>{
 const {readSkillInput,scriptureSkill}=await import("../lib/scripture-skill");
 assert.equal(readSkillInput({query:"Как простить?",depth:"unbounded"}),null);
 const input=readSkillInput({query:"Мне хочется отплатить своему обидчику",depth:"deep",maxBytes:10000});
 assert.ok(input);
 const pack=await scriptureSkill(input);
 assert.equal(pack.recursive.depth,"deep");
 assert.ok(pack.recursive.steps.length>0&&pack.recursive.steps.length<=8);
 assert.ok(pack.evidence.length<=24);
 assert.equal(pack.references[0],"Rom.12.19");
});
test("reserve a second-hop budget and do not let neighbors displace discoveries",async()=>{
 const roots=["Matt.5.44","John.5.4","John.3.16"];
 const children=["Rom.12.19","Phil.4.6","Jas.1.19"];
 const next=["Eph.4.32","Matt.6.34","Jas.1.20"];
 const result=await expandResearch(roots.map(verse),roots,"deep",async(r):Promise<Expansion>=>{
  const i=roots.indexOf(r),j=children.indexOf(r);
  return {evidence:[verse(r),verse("Gen.1.1"),verse("Gen.1.2"),verse("Gen.1.3")],links:(i>=0?[children[i]]:j>=0?[next[j]]:[]).map(osis=>({osis,relation:"PUBLISHED_GRAPH"}))};
 });
 assert.equal(result.trace.steps.filter(x=>x.level===2).length,2);
 assert.ok(result.evidence.some(x=>x.osis==="Eph.4.32"));
 assert.ok(result.trace.steps.length<=8);
});

test("independent roots execute concurrently but trace stays deterministic",async()=>{
 let active=0,peak=0;
 const roots=["Matt.5.44","Rom.12.19"];
 const result=await expandResearch([],roots,"standard",async(r)=>{
  active++;peak=Math.max(peak,active);
  await new Promise(resolve=>setTimeout(resolve,r===roots[0]?20:5));active--;
  return {evidence:[verse(r)],links:[]};
 });
 assert.equal(peak,2);assert.deepEqual(result.trace.steps.map(x=>x.osis),roots);
});
