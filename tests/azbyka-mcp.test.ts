import {test} from "node:test";
import assert from "node:assert/strict";
import {withMcpLinks} from "../lib/azbyka-mcp";
test("MCP read-only verse join checks identity, source and author; no body reaches the client",async()=>{
 const good={id:61884,interpretation:76,source:1292,quoteUrl:"https://azbyka.ru/otechnik/Ioann_Zlatoust/besedy-na-evangelie-ot-matfeja/19",content:"PRIVATE"};
 let calls=0;
 const provider=withMcpLinks(async(tool,{entity,where,fields})=>{
  calls++;assert.equal(tool,"biblia_list");assert.ok(!fields.includes("content"));
  if(entity==="Verse"){assert.equal(where.slug,"Mt.6:8");return {entity,items:[{id:29562,slug:where.slug}]}}
  if(entity==="VerseToInterp")return {entity,items:[{verse:29562,interpretationTranslation:61884}]};
  return {entity,items:[good,{...good,quoteUrl:"https://example.org/"},{...good,id:61885},{...good,interpretation:133}]};
 },async()=>null,async()=>{});
 const r=await provider("Matt.6.8");
 assert.equal(calls,3);assert.equal(r?.authors.length,1);assert.equal(r?.authors[0].workUrl,good.quoteUrl);
 assert.deepEqual(r?.evidence,[]);assert.ok(!JSON.stringify(r).includes("PRIVATE"));
 assert.equal(await provider("Matt.99.99"),null);assert.equal(calls,3);
});
test("MCP outage preserves existing web provider",async()=>{
 let fallback=0;
 const p=withMcpLinks(async()=>{throw Error("unavailable")},async()=>{fallback++;return null},async()=>{});
 assert.equal(await p("John.1.14"),null);assert.equal(fallback,1);
});
