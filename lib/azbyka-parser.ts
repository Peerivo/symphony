import {parse,type DefaultTreeAdapterTypes as T} from "parse5";
import {createHash} from "node:crypto";
import type {Evidence} from "./research";
type Node=T.Node;
type Element=T.Element;
export type Permission={workUrl:string;rightsEvidence:string;display:boolean;model:boolean};
export type Author={sourceAuthority?:import("./azbyka-discovery").CommentaryAuthority;id:string;name:string;url:string;workUrl:string|null;workTitle:string|null;status:"LINK_ONLY"|"TEXT_PERMITTED"};
export type Parsed={authors:Author[];evidence:Evidence[]};
const host="https://azbyka.ru";
const isElement=(n:Node):n is Element=>"tagName" in n;
const attr=(n:Element,k:string)=>n.attrs.find(a=>a.name===k)?.value;
const has=(n:Element,c:string)=>(attr(n,"class")??"").split(/\s+/).includes(c);
const children=(n:Node):Node[]=>"childNodes" in n?n.childNodes:[];
function* walk(n:Node):Generator<Element>{
 if(isElement(n))yield n;
 for(const c of children(n))yield* walk(c);
}
const ignored=new Set(["script","style","template","noscript","svg","button","nav","input","iframe"]);
function text(n:Node):string{
 if(n.nodeName==="#text"&&"value" in n)return n.value;
 if(isElement(n)&&(ignored.has(n.tagName)||attr(n,"hidden")!==undefined||attr(n,"aria-hidden")==="true"||["favorite","btn-title-link-copy","bg_data_tooltip","controls"].some(c=>has(n,c))))return "";
 return children(n).map(text).join("");
}
const clean=(s:string)=>s.replace(/\s+/gu," ").trim();
const sha=(s:string)=>createHash("sha256").update(s).digest("hex");
function safeWork(raw:string|undefined){
 if(!raw)return null;
 try{const u=new URL(raw,host);return u.origin===host&&!u.username&&!u.password&&u.pathname.startsWith("/otechnik/")&&!u.search?u.href:null}catch{return null}
}
function address(raw:string|undefined){
 if(!raw)return null;
 try{const u=new URL(raw,host);return u.origin===host&&u.pathname==="/biblia/in/"&&!u.username&&!u.password&&!u.hash?decodeURIComponent(u.search).replace(/=$/,""):null}catch{return null}
}
export function parseAzbyka(html:string,pageUrl:string,osis:string,permissions:readonly Permission[],retrievedAt:string):Parsed|null{
 const doc=parse(html);
 const nodes=[...walk(doc)];
 const canonical=nodes.filter(n=>n.tagName==="link"&&attr(n,"rel")==="canonical");
 if(canonical.length!==1||!address(pageUrl)||address(attr(canonical[0],"href"))!==address(pageUrl))return null;
 const layout=nodes.filter(n=>has(n,"interpret-layout"));
 if(layout.length!==1)return null;
 const authors:Author[]=[], evidence:Evidence[]=[];const seen=new Set<string>();
 for(const block of [...walk(layout[0])].filter(n=>has(n,"interpretation")).slice(0,80)){
  const inner=[...walk(block)], headings=inner.filter(n=>n.tagName==="h2"), bodies=inner.filter(n=>has(n,"interp-content"));
  if(headings.length!==1||bodies.length!==1)continue;
  const id=attr(headings[0],"id"),name=clean(text(headings[0]));
  if(!id||!/^[-a-z0-9_]{1,120}$/i.test(id)||!name||name.length>200||seen.has(id))continue;
  seen.add(id);
  const links=inner.filter(n=>n.tagName==="a"&&has(n,"interp-src__link"));
  const workUrl=links.length===1?safeWork(attr(links[0],"href")):null;
  const workTitle=workUrl?clean(text(links[0])).slice(0,240):null;
  const grant=workUrl?permissions.find(p=>p.workUrl===workUrl&&p.display===true&&typeof p.rightsEvidence==="string"&&p.rightsEvidence.trim()):undefined;
  const url=pageUrl+"#"+id;
  authors.push({id,name,url,workUrl,workTitle,status:grant?"TEXT_PERMITTED":"LINK_ONLY"});
  if(!grant)continue;
  const paragraphs=[...walk(bodies[0])].filter(n=>n.tagName==="p");
  for(const [index,n] of paragraphs.slice(0,80).entries()){
   const value=clean(text(n));
   if(value.length<30||value.length>1000)continue;
   evidence.push({id:"azbyka:"+sha(url+"|"+index+"|"+value).slice(0,24),kind:"EXTERNAL_COMMENTARY",text:value,truncated:false,source:"Азбука веры",url,locator:osis+" · "+id+" · p"+(index+1),osis,attribution:name,edition:workTitle??undefined,language:"ru",modelEligible:grant.model===true,rightsEvidence:grant.rightsEvidence,pageUrl,retrievedAt,checksum:"sha256:"+sha(value)});
  }
 }
 return {authors,evidence};
}
