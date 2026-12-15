import test from "node:test";
import assert from "node:assert/strict";
import {canonicalBooks,canonicalOT,canonicalNT,assertCanonicalCollection} from "../lib/scripture-canon";
import {indexedBooks,indexedChapter,indexedVerse,searchIndex} from "../lib/scripture-index";
import {parseReference} from "../lib/search-query";
import {AZBYKA_BOOK_ALIASES} from "../lib/external-commentary";
import snapshot from "../fixtures/sources/azbyka-mcp-pilot-20261215.json";
test("66 canonical books match the independent Azbyka catalogue, not merely its count",()=>{
 assert.equal(canonicalOT.length,39);assert.equal(canonicalNT.length,27);
 assertCanonicalCollection(indexedBooks());
 assert.deepEqual(canonicalBooks.map(b=>AZBYKA_BOOK_ALIASES[b]).sort(),snapshot.books.filter(b=>b.canonical).map(b=>b.slug).sort());
 assert.equal(snapshot.books.filter(b=>!b.canonical).length,11);
 assert.throws(()=>assertCanonicalCollection([...canonicalBooks.slice(1).map(book=>({book})),{book:"Wis"}]));
 assert.throws(()=>assertCanonicalCollection([...canonicalBooks.slice(1).map(book=>({book})),{book:"Rev"}]));
});
test("Proverbs is complete, and Wisdom is not mislabeled as Proverbs",()=>{
 assert.equal(indexedBooks().find(b=>b.book==="Prov")?.chapters,31);
 assert.equal(Array.from({length:31},(_,i)=>indexedChapter("Prov",i+1).length).reduce((a,b)=>a+b,0),918);
 for(const q of ["Притч. 1:1","Книга Притчей Соломоновых 1:1","Притчи Соломона 1:1"]){
  assert.equal(parseReference(q)?.osis,"Prov.1.1");assert.equal(searchIndex(q)[0]?.osis,"Prov.1.1");
 }
 assert.ok(indexedVerse("Prov.31.31"));assert.equal(parseReference("Прем. 1:4"),null);
});
