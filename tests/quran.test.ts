import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import {quranEdition,quranChapter,quranVerse} from "../lib/quran";
import dataset from "../fixtures/sources/tanzil/quran-uthmani.json";
test("all 6236 Arabic ayat preserve exact official bytes, sequential addresses and original notice",()=>{
 const raw=readFileSync(new URL("../fixtures/sources/tanzil/quran-uthmani.txt",import.meta.url));
 assert.equal(createHash("sha256").update(raw).digest("hex"),"6933e133dd56db778c801bf738848454e43648105a151e8d84d86a7cae39ec5f");
 assert.equal(dataset.sha256,quranEdition.sha256);
 const text=raw.toString("utf8"), start=text.indexOf("# PLEASE DO NOT REMOVE");
 assert.equal(dataset.copyrightNotice,text.slice(start));
 const rows=text.slice(0,start).split(/\r?\n/).filter(Boolean);
 assert.equal(rows.length,6236);
 for(const line of rows){
   const [s,a,...parts]=line.split("|");
   assert.equal(quranVerse(Number(s),Number(a))?.text,parts.join("|"));
 }
 assert.equal(Array.from({length:114},(_,i)=>quranChapter(i+1).length).reduce((a,b)=>a+b,0),6236);
 assert.equal(quranChapter(1).length,7);
 assert.equal(quranChapter(2).length,286);
 assert.equal(quranChapter(114).length,6);
 for(const [s,a] of [[0,1],[115,1],[114,7],[1,0],[1,1.5]])assert.equal(quranVerse(s,a),null);
});
