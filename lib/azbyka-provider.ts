import {reviewedCommentaryAuthority} from "./azbyka-discovery";
import robotsParser from "robots-parser";
import {parseAzbyka,type Author,type Permission} from "./azbyka-parser";
import {externalCommentaryForVerse} from "./external-commentary";
import type {Evidence} from "./research";
import permissionsFile from "../fixtures/sources/azbyka-permissions.json";

const origin="https://azbyka.ru", robotsUrl=origin+"/robots.txt";
const agent="SymphonyResearch";
const userAgent=agent+"/1.0 (+https://github.com/Peerivo/symphony)";
export type PageStatus="METADATA"|"TEXT_PERMITTED"|"LINK_ONLY"|"ROBOTS_DENIED"|"UNAVAILABLE"|"RATE_LIMITED"|"LAYOUT_UNRECOGNIZED";
export type PageReceipt={osis:string;url:string;status:PageStatus;authors:Author[];retrievedAt?:string};
export type PageResult=PageReceipt&{evidence:Evidence[]};
export type AzbykaProvider=(osis:string)=>Promise<PageResult|null>;
async function getText(fetcher:typeof fetch,url:string,limit:number,contentType:string){
 const res=await fetcher(url,{headers:{"user-agent":userAgent,accept:contentType},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(4500)});
 if(res.status===429||res.status===503)throw Error("RATE_LIMITED");
 if(!res.ok||!res.body||!res.headers.get("content-type")?.toLowerCase().startsWith(contentType))throw Error("UNAVAILABLE");
 const len=Number(res.headers.get("content-length")||0);
 if(len>limit)throw Error("UNAVAILABLE");
 const reader=res.body.getReader(),chunks:Uint8Array[]=[];let size=0;
 try{while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();throw Error("UNAVAILABLE")}chunks.push(value)}}
 finally{reader.releaseLock()}
 return new TextDecoder("utf-8",{fatal:true}).decode(Buffer.concat(chunks));
}
type Options={mode:"link-only"|"metadata"|"permitted";permissions:readonly Permission[];budget:()=>Promise<void>;fetcher?:typeof fetch;now?:()=>number};
export function createAzbykaProvider(options:Options):AzbykaProvider{
 const fetcher=options.fetcher??fetch,now=options.now??Date.now;
 let robots:ReturnType<typeof robotsParser>|null=null,expires=0,cooldown=0,busy=false;
 const cache=new Map<string,{expires:number;result:PageResult}>();
 return async osis=>{
  const link=externalCommentaryForVerse(osis);if(!link)return null;
  const url=link.url, result=(status:PageStatus):PageResult=>({osis,url,status,authors:[],evidence:[]});
  if(options.mode==="link-only")return result("LINK_ONLY");
  const cached=cache.get(osis);
  if(cached&&cached.expires>now())return cached.result;
  if(busy||cooldown>now())return result("RATE_LIMITED");
  busy=true;
  try{
   if(!robots||expires<=now()){
    const raw=await getText(fetcher,robotsUrl,65536,"text/plain");
    if(!/^\s*user-agent\s*:/im.test(raw))return result("ROBOTS_DENIED");
    robots=robotsParser(robotsUrl,raw);expires=now()+300000;
   }
   if(robots.isAllowed(url,agent)!==true)return result("ROBOTS_DENIED");
   if((robots.getCrawlDelay(agent)??0)>0)return result("RATE_LIMITED");
   try{await options.budget()}catch{return result("RATE_LIMITED")}
   const html=await getText(fetcher,url,1024*1024,"text/html");
   const retrievedAt=new Date(now()).toISOString();
   const parsed=parseAzbyka(html,url,osis,options.mode==="permitted"?options.permissions:[],retrievedAt);
   if(!parsed)return result("LAYOUT_UNRECOGNIZED");
   const value:PageResult={osis,url,authors:parsed.authors,evidence:parsed.evidence,retrievedAt,status:parsed.evidence.length?"TEXT_PERMITTED":"METADATA"};
   if(options.mode==="metadata"){
    if(cache.size>=100)cache.delete(cache.keys().next().value!);
    cache.set(osis,{expires:now()+120000,result:value});
   }
   return value;
  }catch(e){if(e instanceof Error&&e.message==="RATE_LIMITED"){cooldown=now()+60000;return result("RATE_LIMITED")}return result("UNAVAILABLE")}
  finally{busy=false}
 };
}
let runtime:AzbykaProvider|undefined;
export function configuredAzbyka(budget:()=>Promise<void>):AzbykaProvider{
 if(!runtime){
  const mode=process.env.AZBYKA_MODE??"metadata";
  const provider=createAzbykaProvider({mode:mode==="metadata"||mode==="permitted"?mode:"link-only",permissions:permissionsFile.version===1?permissionsFile.permissions:[],budget});
  runtime=async osis=>{
   const result=await provider(osis);if(!result)return null;
   const authors=result.authors.flatMap(a=>{const sourceAuthority=reviewedCommentaryAuthority(a.workUrl);return sourceAuthority?[{...a,sourceAuthority}]:[]});
   const urls=new Map(authors.map(a=>[a.url,a.sourceAuthority]));
   const evidence=result.evidence.flatMap(e=>{const sourceAuthority=urls.get(e.url);return sourceAuthority?[{...e,sourceAuthority}]:[]});
   return {...result,authors,evidence,status:result.status==="TEXT_PERMITTED"&&!evidence.length?"METADATA":result.status};
  };
 }
 return runtime;
}
