import {createReadStream,readFileSync,statSync} from "node:fs";
import {createInterface} from "node:readline";
import {buildDenseIndex} from "../lib/dense-scripture-index";
async function main(){
 const [input,identity,out,...extra]=process.argv.slice(2);
 if(!input||!identity||!out||extra.length)throw Error("usage: import-scripture-vectors.ts INPUT.jsonl IDENTITY.json NEW_DIRECTORY");
 if(statSync(input).size>600*1024*1024||statSync(identity).size>16384)throw Error("input_size");
 const config=JSON.parse(readFileSync(identity,"utf8"));
 const lines=createInterface({input:createReadStream(input),crlfDelay:Infinity});
 async function* rows(){for await(const line of lines){if(line.length>65536)throw Error("line_size");if(line.trim())yield JSON.parse(line)}}
 console.log(JSON.stringify(await buildDenseIndex(rows(),config,out)));
}
main().catch(e=>{console.error(JSON.stringify({error:e instanceof Error?e.message:"import_failed"}));process.exitCode=1});
