import test from "node:test";
import assert from "node:assert/strict";
import {readingPreview} from "../lib/reading-preview";
import {publicSearch} from "../lib/public-search";
test("short text remains whole, long preview is exact original prefix",()=>{
 assert.deepEqual(readingPreview("Короткий текст."),{text:"Короткий текст.",hasMore:false});
 const text="Первое предложение о духовной жизни. Второе предложение о молитве. Третье предложение о любви. ".repeat(20);
 const p=readingPreview(text);
 assert.ok(p.hasMore);assert.ok(text.startsWith(p.text));assert.ok(p.text.length<=300);
 assert.ok(p.text.endsWith("."));
});
test("real patristic cards preserve source and Russian verse labels",()=>{
 const r=publicSearch("Притч. 3:7")!;
 const c=r.directFeofan.find(x=>x.id==="feofan1881-083")!;
 assert.ok(c.linkedLabels.includes("Притч. 3:7"));
 const p=readingPreview(c.text);assert.ok(p.hasMore);assert.ok(c.text.startsWith(p.text));
 assert.ok(p.text.length<=300);assert.ok(c.url.startsWith("https://"));
});
