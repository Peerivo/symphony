import {readFileSync,statSync} from "node:fs";
import {join} from "node:path";
import {rankKnownQuestionVectors,questionEncoder} from "../lib/known-question-index";
import {knownQuestionFormulations} from "../lib/known-answers";
const dir=process.argv[2];if(!dir)throw Error("usage: search-known-question-index.ts INDEX < embedding.json");
const path=join(dir,"vectors.f32"),manifest=join(dir,"manifest.json");
if(statSync(path).size!==knownQuestionFormulations().length*questionEncoder.dimensions*4||statSync(manifest).size>16384)throw Error("invalid index files");
const raw=readFileSync(0,"utf8");if(raw.length>50000)throw Error("query embedding too large");
console.log(JSON.stringify(rankKnownQuestionVectors(JSON.parse(readFileSync(manifest,"utf8")),readFileSync(path),JSON.parse(raw)),null,2));
