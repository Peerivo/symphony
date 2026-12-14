// Dry-run by default; full-text storage rehearsal is allowed only on a fresh loopback test DB.
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {validateManifest} from "./ingestion-contract.mjs";
const dir=new URL("../fixtures/sources/synodal/",import.meta.url);
const provenance=JSON.parse(readFileSync(new URL("provenance.json",dir),"utf8"));
const sha=b=>createHash("sha256").update(b).digest("hex");
const revision="9586bd8228a747962df1ee8692730422fb7eb2ec";
if(provenance.revision!==revision||provenance.files["synodal.json"]!=="553df7df63cff838fabac65b480aaf1a07ad59d536c14c140c93e1b29d801bb4")throw Error("unexpected edition");
for(const name of ["synodal.json","metadata.json","SOURCES.md","DATA-LICENSE.md"]){
 if(sha(readFileSync(new URL(name,dir)))!==provenance.files[name])throw Error("source hash mismatch: "+name);
}
const corpus=JSON.parse(readFileSync(new URL("synodal.json",dir),"utf8")),metadata=JSON.parse(readFileSync(new URL("metadata.json",dir),"utf8"));
if(metadata.sourceVerified!==true||metadata.license!=="public-domain"||corpus.license!=="public-domain")throw Error("rights unverified");
const prefix="midvash-synodal-9586bd82",base="https://github.com/midvash/bible-data";
const edition="Синодальный перевод · midvash/eBible (66 книг)";
const source={name:edition,kind:"SCRIPTURE",canonicalUrl:base+"/tree/"+revision+"/versions/ru/synodal",rightsStatus:"PUBLIC_DOMAIN",rightsEvidence:base+"/blob/"+revision+"/SOURCES.md; metadata.json sourceVerified=true; frozen snapshot retrieved "+provenance.retrievedAt+" (date precision); see fixtures/sources/synodal/provenance.json",license:"Public Domain (source declaration)",fetchedAt:provenance.retrievedAt+"T00:00:00Z",checksum:"sha256:"+provenance.files["synodal.json"],parserVersion:"symphony-synodal-db-plan/1"};
const works=corpus.books.map(b=>({key:prefix+":"+b.book,title:b.englishName,language:"ru",edition,passages:b.chapters.flatMap(c=>{
 const ch=b.book+"."+c.chapter,key=prefix+":"+ch;
 return [{key,ordinal:c.chapter*1000,kind:"CHAPTER",text:c.verses.map(v=>v.text).join("\n"),locator:ch,language:"ru"},...c.verses.map(v=>{
 const osis=ch+"."+v.number;
 return {key:prefix+":"+osis,parentKey:key,ordinal:c.chapter*1000+v.number,kind:"VERSE",text:v.text,locator:osis,language:"ru",verse:{osis,book:b.book,chapter:c.chapter,verse:v.number}};
 })];
})}));
const manifest=validateManifest({manifestVersion:1,mode:"FULL_TEXT",source,corpus:{slug:prefix,name:edition,kind:"SCRIPTURE",language:"ru"},works});
const passages=manifest.works.flatMap(w=>w.passages);
const count={books:manifest.works.length,chapters:passages.filter(p=>p.kind==="CHAPTER").length,verses:passages.filter(p=>p.verse).length,passages:passages.length};
if(count.books!==66||count.chapters!==1189||count.verses!==31169)throw Error("corpus counts mismatch");
const manifestSha=sha(JSON.stringify(manifest));
const report={edition:prefix,sourceSha256:provenance.files["synodal.json"],manifestSha256:manifestSha,...count,reviewStatus:"DRAFT"};
if(process.argv.length===2){console.log(JSON.stringify({...report,mode:"DRY_RUN"}));}
else if(process.argv.length===3&&process.argv[2]==="--apply-test"){
 await applyTest();
}else throw Error("usage: node scripts/prepare-synodal-db.mjs [--apply-test]");

async function applyTest(){
 const url=new URL(process.env.TEST_DATABASE_URL||"");
 if(!["postgres:","postgresql:"].includes(url.protocol)||url.hostname!=="127.0.0.1"||url.pathname!=="/symphony_test")throw Error("explicit fresh loopback symphony_test database required");
 process.env.DATABASE_URL=url.href;process.env.DIRECT_URL=url.href;
 const {PrismaClient}=await import("@prisma/client");
 const db=new PrismaClient({datasources:{db:{url:url.href}}});
 const id=key=>"syn_"+sha(key).slice(0,40);
 const insert=async(model,rows)=>{for(let i=0;i<rows.length;i+=500){const batch=rows.slice(i,i+500);if((await model.createMany({data:batch})).count!==batch.length)throw Error("short insert");}};
 const start=Date.now();
 try{
  await db.$transaction(async tx=>{
   const [target]=await tx.$queryRaw`SELECT current_database() AS database`;
   if(target.database!=="symphony_test"||await tx.verse.count()||await tx.corpus.count()||await tx.source.count())throw Error("not a fresh disposable database; never reconcile by overwrite");
   const src=await tx.source.create({data:{...manifest.source,fetchedAt:new Date(manifest.source.fetchedAt)}});
   const cor=await tx.corpus.create({data:{slug:manifest.corpus.slug,name:manifest.corpus.name,kind:"SCRIPTURE",language:"ru",sourceId:src.id}});
   const workRows=manifest.works.map(w=>({id:id(w.key),importKey:w.key,corpusId:cor.id,sourceId:src.id,title:w.title,language:w.language,edition:w.edition}));
   await insert(tx.work,workRows);
   const pRows=manifest.works.flatMap(w=>w.passages.map(p=>({id:id(p.key),workId:id(w.key),importKey:p.key,parentId:p.parentKey?id(p.parentKey):null,sourceId:src.id,ordinal:p.ordinal,kind:p.kind,text:p.text,locator:p.locator,language:p.language,reviewStatus:"DRAFT"})));
   await insert(tx.passage,pRows.filter(p=>p.kind==="CHAPTER"));
   await insert(tx.passage,pRows.filter(p=>p.kind==="VERSE"));
   const verseRows=passages.filter(p=>p.verse).map(p=>({...p.verse,passageId:id(p.key),id:id("verse:"+p.key)}));
   await insert(tx.verse,verseRows);
   const readback=await tx.verse.findMany({select:{osis:true,passage:{select:{text:true,reviewStatus:true,parent:{select:{kind:true,locator:true,workId:true}},workId:true}}}});
   const expected=new Map(passages.filter(p=>p.verse).map(p=>[p.verse.osis,p.text]));
   if(readback.length!==count.verses||readback.some(v=>v.passage.text!==expected.get(v.osis)||v.passage.reviewStatus!=="DRAFT"||v.passage.parent?.kind!=="CHAPTER"||v.passage.parent.locator!==v.osis.split(".").slice(0,2).join(".")||v.passage.parent.workId!==v.passage.workId))throw Error("readback mismatch");
   if(await tx.passage.count({where:{reviewStatus:"PUBLISHED"}})!==0||await tx.passage.count()!==count.passages)throw Error("publication or count mismatch");
   const submission=await tx.submission.create({data:{title:"Full Synodal draft storage rehearsal",sourceId:src.id,sourceUrl:src.canonicalUrl,notes:JSON.stringify({...report,mode:"TEST_ONLY",sourceRevision:revision})}});
   await tx.ingestionRun.create({data:{sourceId:src.id,submissionId:submission.id,stage:"EXTRACTION",status:"SUCCEEDED",parserVersion:src.parserVersion,rawChecksum:src.checksum,startedAt:new Date(start),finishedAt:new Date()}});
  },{isolationLevel:"Serializable",maxWait:2000,timeout:60000});
  console.log(JSON.stringify({...report,mode:"TEST_ONLY",readback:"VERIFIED",published:0,elapsedMs:Date.now()-start}));
 }finally{await db.$disconnect();}
}
