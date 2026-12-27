import sharp from "sharp";
import {fileURLToPath} from "node:url";
import {createHash} from "node:crypto";
const art=fileURLToPath(new URL("./lake.webp",import.meta.url));
export const esc=s=>s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
function anchor({url,label}){
 const u=new URL(url);
 if(u.protocol!=="https:"||!["azbyka.ru","ru.wikisource.org"].includes(u.hostname)||u.username||u.password||u.port)throw Error("source");
 return '<a href="'+esc(u.href)+'">'+esc(label)+'</a>';
}
export function caption(item,answer=item.answer){
 if(!item.verses?.length||!answer?.trim())throw Error("incomplete");
 const refs=item.verses.map(anchor).join("  ·  ");
 const parts=["<b>"+esc(item.question)+"</b>",esc(answer),"<b>Священное Писание</b>\n"+refs];
 if(item.father)parts.push("<b>Святоотеческие наставления</b>\n"+anchor(item.father));
 parts.push('<a href="https://symphony.peerivo.net/">Симфония</a>');
 const html=parts.join("\n\n");
 if(html.replace(/<[^>]+>/g,"").replace(/&(?:lt|gt|amp|quot);/g,"x").length>1024)throw Error("long");
 return html;
}
export function reflow(answer){
 // Preserve the whole answer, especially qualifications and safety guidance.
 return answer.replace(/([.!?][»”]?)\s+/gu,"$1\n\n").trim();
}
function rows(q,size){
 const lines=[];
 let units=0;
 for(const word of q.split(/\s+/)){
  const w=[...word].reduce((n,c)=>n+(/[ШЩЮМФЖшщюж]/u.test(c)?.96:/[иуоабвгдеёзйклмнопрстфхцчъыьэя]/u.test(c)?.64:.73),0)*size;
  if(w>650)return null;
  if(!lines.length||units+w+size*.33>650){lines.push(word);units=w}
  else {lines[lines.length-1]+=" "+word;units+=size*.33+w}
 }
 return lines;
}
export async function picture(item,rev){
 let lines,size;
 for(size=76;size>=24;size-=2){
  lines=rows(item.question,size);
  if(lines&&lines.length*size*1.22<=470)break;
 }
 if(!lines||size<24)throw Error("layout");
 const alt=rev%2===0;
 const start=397-(lines.length-1)*size*.6+size*.25;
 const title=lines.map((l,i)=>'<text x="74" y="'+(start+i*size*1.2)+'" font-size="'+size+'">'+esc(l)+'</text>').join("");
 const svg='<svg width="1200" height="800" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="t"><stop stop-color="'+(alt?"#30251e":"#0b2928")+'" stop-opacity=".91"/><stop offset=".45" stop-color="#122d2d" stop-opacity=".65"/><stop offset=".83" stop-color="#122d2d" stop-opacity="0"/></linearGradient></defs><rect width="1200" height="800" fill="url(#t)"/><g fill="#f3d9a1" font-family="DejaVu Sans"><text x="76" y="106" font-size="24" letter-spacing="6">СИМФОНИЯ</text><path d="M76 138h68" stroke="#f3d9a1" stroke-width="3"/><text x="76" y="717" font-size="26">'+esc(item.verses.slice(0,2).map(v=>v.label).join("  ·  "))+'</text></g><g fill="#fff9ec" font-family="Nimbus Roman, DejaVu Sans">'+title+'</g></svg>';
 const image=sharp(art);
 if(alt)image.modulate({saturation:.65,brightness:.95});
 return image.composite([{input:Buffer.from(svg)}]).jpeg({quality:91}).toBuffer();
}
export const digest=(...args)=>{const h=createHash("sha256");for(const a of args)h.update(a);return h.digest("hex")};
