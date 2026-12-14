import test from "node:test";
import assert from "node:assert/strict";
import {retrieveScripture} from "../lib/concept-retrieval";
import {consensusRank,consensusSearch} from "../lib/consensus-search";
import {passageWindows,searchPassages} from "../lib/passage-search";
import {indexedVerse} from "../lib/scripture-index";
import {readResearchOptions} from "../lib/research-options";
import {scriptureSkill,readSkillInput} from "../lib/scripture-skill";
test("window search covers every verse without crossing chapters",()=>{
 const w=passageWindows().windows;
 assert.equal(w.length,10789);assert.equal(new Set(w.flatMap(x=>x.refs)).size,31169);
 assert.ok(w.every(x=>x.refs.length<=6&&new Set(x.refs.map(r=>r.split(".").slice(0,2).join("."))).size===1));
 assert.ok(searchPassages("любите врагов ваших",10).every(r=>!!indexedVerse(r)));
});
test("consensus counts each family only once, rewards overlapping votes and rejects invalid addresses",()=>{
 const votes=[{family:"one",refs:["Rom.12.19","Eph.4.32","John.999.999"]},{family:"two",refs:["Eph.4.32"]}];
 const a=consensusRank(votes),b=consensusRank([...votes,votes[0]]);
 assert.deepEqual(a,b);assert.equal(a[0].osis,"Eph.4.32");assert.equal(a[0].families.length,2);
});
test("bounded rounds preserve exact addresses, comparative references and remembered quotes",()=>{
 for(const n of [0,1,2,4,6]){
  assert.deepEqual(consensusSearch("Ин 5:4",n).references,["John.5.4"]);
  assert.deepEqual(consensusSearch("Коран 4:171",n).references,[]);
  assert.deepEqual(consensusSearch("любите врагов ваших",n).references,retrieveScripture("любите врагов ваших").references);
 }
 assert.equal(readResearchOptions({consensusRounds:7}),null);
 assert.equal(readResearchOptions({searchExpansion:{queries:[],references:["John.999.999"]}}),null);
});
test("model-neutral skill accepts verified semantic navigation hypotheses",async()=>{
 const q="Запрещает ли Библия любые изображения?";
 const input=readSkillInput({query:q,searchExpansion:{queries:["не делай себе кумира","херувимы из золота"],references:["Exod.20.4","Exod.25.18","Num.21.8"]},consensusRounds:0});
 assert.ok(input);const pack=await scriptureSkill(input);
 assert.ok(pack.evidence.some(e=>e.osis==="Exod.20.4"||e.osis==="Exod.25.18"));
 assert.ok(pack.evidence.every(e=>indexedVerse(e.osis!)?.text===e.text));
});

test("observed Azbyka metadata is link-only, never evidence or arbitrary fetch",async()=>{
 const {azbykaDiscoveryLinks,azbykaSiteSearch,isReviewedSaintWork,reviewedCommentaryAuthority}=await import("../lib/azbyka-discovery");
 const links=azbykaDiscoveryLinks(["Matt.10.34","John.999.999"]);
 assert.ok(links.some(x=>x.title.includes("Феофилакт")));
 assert.ok(links.every(x=>x.mode==="LINK_ONLY"&&x.editorialStatus==="DRAFT"&&!Object.hasOwn(x,"text")));
 assert.deepEqual(azbykaDiscoveryLinks(["Matt.21.19","Mark.11.25","Luke.12.16"]),[]);
 assert.ok(isReviewedSaintWork("https://azbyka.ru/otechnik/Ioann_Zlatoust/tolkovanie-na-pervoe-poslanie-k-fessalonikijtsam/7"));
 const secondary="https://azbyka.ru/otechnik/Veniamin_Platonov/duh-evangelskoj-zapovedi-o-proshenii-obid/";
 assert.ok(!isReviewedSaintWork(secondary));
 assert.equal(reviewedCommentaryAuthority(secondary),"AUTHOR_COMMENTARY");
 assert.equal(reviewedCommentaryAuthority("https://azbyka.ru/otechnik/Veniamin_Platonov/unknown/"),null);
 assert.ok(azbykaDiscoveryLinks(["Matt.18.22"]).some(x=>x.sourceAuthority==="AUTHOR_COMMENTARY"));
 assert.ok(azbykaDiscoveryLinks(["Gen.1.1"]).some(x=>x.sourceAuthority==="AUTHOR_COMMENTARY"));
 assert.deepEqual(azbykaDiscoveryLinks(["Luke.12.16","Matt.21.19","Mark.11.25"]),[]);
 assert.ok(!isReviewedSaintWork("https://example.invalid/otechnik/Ioann_Zlatoust/foo"));
 assert.equal(azbykaSiteSearch.url,"https://azbyka.ru/sear/");
});
