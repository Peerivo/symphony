import {createHash} from "node:crypto";
import {indexedAddresses,indexedVerse} from "../lib/scripture-index";
async function main(){
 for(const osis of indexedAddresses()){
  const text=indexedVerse(osis)!.text;
  if(!process.stdout.write(JSON.stringify({osis,text,textSha256:createHash("sha256").update(text).digest("hex")})+"\n"))await new Promise<void>(resolve=>process.stdout.once("drain",resolve));
 }
}
main().catch(()=>{process.exitCode=1});
