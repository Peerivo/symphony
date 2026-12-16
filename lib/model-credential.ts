import {readFileSync,openSync,fstatSync,closeSync,constants} from "node:fs";
import {isAbsolute,join} from "node:path";
const credentialName="symphony-model-api-key";
/** Only the dedicated systemd credential, or the legacy operator environment.
 * Fail closed when both mechanisms are specified; never log credential content. */
export function configuredModelCredential(env:Record<string,string|undefined>){
 const directory=env.CREDENTIALS_DIRECTORY;
 if(directory!==undefined){
  if(!directory||!isAbsolute(directory)||env.SYMPHONY_AI_API_KEY!==undefined)return null;
  try{
   const fd=openSync(join(directory,credentialName),constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
   try{
    const info=fstatSync(fd);
    if(!info.isFile()||info.size>8192||info.size===0)return null;
    const value=readFileSync(fd,"utf8").trim();
    return /^[\x21-\x7e]{1,8192}$/.test(value)?value:null;
   }finally{closeSync(fd)}
  }catch{return null}
 }
 const value=env.SYMPHONY_AI_API_KEY;
 return value&&/^[\x21-\x7e]{1,8192}$/.test(value)?value:null;
}
