import test from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
test("full Synodal DB plan has exact counts and deterministic source identity; no database needed",()=>{
 const a=spawnSync(process.execPath,["scripts/prepare-synodal-db.mjs"],{encoding:"utf8"});
 assert.equal(a.status,0,a.stderr);
 const r=JSON.parse(a.stdout);assert.equal(r.books,66);assert.equal(r.chapters,1189);assert.equal(r.verses,31169);assert.equal(r.passages,32358);assert.equal(r.mode,"DRY_RUN");assert.equal(r.reviewStatus,"DRAFT");
 const b=spawnSync(process.execPath,["scripts/prepare-synodal-db.mjs"],{encoding:"utf8"});assert.equal(a.stdout,b.stdout);
});
test("test-only loader rejects a nonlocal or non-test DB before connection",()=>{
 const a=spawnSync(process.execPath,["scripts/prepare-synodal-db.mjs","--apply-test"],{encoding:"utf8",env:{...process.env,TEST_DATABASE_URL:"postgresql://test:test@example.invalid/symphony"}});
 assert.notEqual(a.status,0);assert.match(a.stderr,/explicit fresh loopback/);
});
