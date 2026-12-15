/** A verbatim beginning, never a rewritten summary. Prefer whole sentences, then a word boundary. */
export function readingPreview(text:string,maxChars=300){
 const value=text.trim();
 if(value.length<=maxChars)return {text:value,hasMore:false};
 const segmenter=new Intl.Segmenter("ru",{granularity:"sentence"});
 let end=0,count=0;
 for(const part of segmenter.segment(value)){
  const next=part.index+part.segment.length;
  if(next>maxChars||count>=3)break;
  end=next;count++;
 }
 if(end===0){
  const prefix=value.slice(0,maxChars+1);
  const boundaries=[...prefix.matchAll(/\s+/gu)].map(m=>m.index??0).filter(i=>i>0&&i<=maxChars);
  end=boundaries.at(-1)??maxChars;
  if(end>0&&/[\uD800-\uDBFF]/u.test(value[end-1]))end--;
 }
 return {text:value.slice(0,end).trimEnd(),hasMore:true};
}
