import test from "node:test";
import assert from "node:assert/strict";
const testUrl=process.env.TEST_DATABASE_URL;
test("PostgreSQL recursive graph: only public evidence and same-work context; follow vetted nodes through graph links",{skip:!testUrl},async()=>{
 if(!new URL(testUrl!).pathname.endsWith("_test"))throw Error("disposable test DB required");
 process.env.DATABASE_URL=testUrl;process.env.DIRECT_URL=testUrl;
 const {db}=await import("../lib/db");
 const {publishedKnowledge}=await import("../lib/recursive-knowledge");
 const {expandResearch}=await import("../lib/recursive-research");
 const sourceIds:string[]=[],passageIds:string[]=[],fragmentIds:string[]=[],links:string[]=[];
 let corpusId:string|undefined;
 try{
  const source=await db.source.create({data:{name:"Synthetic graph test",kind:"SCRIPTURE",canonicalUrl:"https://example.invalid/recursive-test",rightsStatus:"PUBLIC_DOMAIN",rightsEvidence:"Synthetic only",fetchedAt:new Date(),checksum:"test",parserVersion:"test"}});
  sourceIds.push(source.id);
  const blocked=await db.source.create({data:{name:"Blocked",kind:"COMMENTARY",canonicalUrl:"https://example.invalid/recursive-blocked",rightsStatus:"LINK_ONLY"}});
  sourceIds.push(blocked.id);
  const corpus=await db.corpus.create({data:{slug:"recursive-test",name:"Synthetic only",kind:"SCRIPTURE",sourceId:source.id}});corpusId=corpus.id;
  const work=await db.work.create({data:{corpusId,sourceId:source.id,title:"TEST edition"}});
  const other=await db.work.create({data:{corpusId,sourceId:source.id,title:"Other edition"}});
  async function add(osis:string,workId=work.id,reviewStatus:"PUBLISHED"|"DRAFT"="PUBLISHED"){
   const [book,c,v]=osis.split(".");
   const p=await db.passage.create({data:{workId,sourceId:source.id,ordinal:passageIds.length+1,kind:"VERSE",text:"Synthetic "+osis,locator:osis,reviewStatus,verse:{create:{osis,book,chapter:Number(c),verse:Number(v)}}}});passageIds.push(p.id);return p;
  }
  const root=await add("Matt.5.44"),second=await add("Rom.12.19"),third=await add("Eph.4.32"),draft=await add("Matt.5.43",work.id,"DRAFT");
  await add("Matt.5.45",other.id);await add("Matt.5.46");
  for(const [from,to] of [[root,second],[second,third],[third,second],[root,draft]]){
   const link=await db.knowledgeLink.create({data:{fromType:"Passage",fromId:from.id,toType:"Passage",toId:to.id,kind:"PARALLEL_TO"}});links.push(link.id);
  }
  for(const [s,status,txt] of [[source,"PUBLISHED","Синтетическое толкование. Рим. 12:19."],[source,"DRAFT","PRIVATE DRAFT"],[blocked,"PUBLISHED","BLOCKED TEXT"]] as const){
   const f=await db.sourceFragment.create({data:{sourceId:s.id,quotedText:txt,locator:"test",reviewStatus:status}});fragmentIds.push(f.id);
   await db.interpretation.create({data:{passageId:root.id,sourceFragmentId:f.id,reviewStatus:"PUBLISHED"}});
  }
  const signal=new AbortController().signal;
  const data=await publishedKnowledge("Matt.5.44",signal);
  assert.equal(data.provider,"DATABASE");assert.ok(data.evidence.some(e=>e.osis==="Matt.5.46"));
  assert.ok(!data.evidence.some(e=>e.osis==="Matt.5.43"||e.osis==="Matt.5.45"));
  assert.equal(data.evidence.filter(e=>e.kind==="SOURCE_FRAGMENT").length,1);
  assert.ok(data.links.some(e=>e.osis==="Rom.12.19"));assert.ok(!data.links.some(e=>e.osis==="Matt.5.43"));
  const result=await expandResearch([],["Matt.5.44"],"deep",publishedKnowledge);
  assert.ok(result.evidence.some(e=>e.osis==="Eph.4.32"));assert.ok(result.trace.steps.every(x=>x.provider==="DATABASE"));
 }finally{
  await db.knowledgeLink.deleteMany({where:{id:{in:links}}});
  if(corpusId)await db.corpus.delete({where:{id:corpusId}});
  await db.sourceFragment.deleteMany({where:{id:{in:fragmentIds}}});
  await db.source.deleteMany({where:{id:{in:sourceIds}}});await db.$disconnect();
 }
});
