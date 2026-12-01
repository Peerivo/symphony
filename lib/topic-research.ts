import {indexedEvidence} from "./scripture-index";
import {comparativeTopics, type ComparativeSource} from "./interreligious";
import {transformationTopics} from "./transform-thinking";
import {parseReference} from "./search-query";
import {parseQuranId, quranEdition} from "./quran";
import {buildEvidence, type Evidence} from "./research";
import {searchCorpus} from "./search";

type TopicSource = {id:string; kind:string; tradition:ComparativeSource["tradition"]; label:string; locator:string; url:string; query?:string};
const transformIds=["heart","mind","good","practice"];
const topics=[
 ...comparativeTopics.map(t=>({...t,id:"compare:"+t.id,comparative:true,sources:t.sources.map(s=>({...s,query:s.kind==="BIBLE_REFERENCE"?s.label:undefined}))})),
 ...transformationTopics.map((t,i)=>({...t,id:"transform:"+transformIds[i],comparative:false,sources:t.references.map(ref=>({
  id:"bible:"+ref,kind:"BIBLE_REFERENCE",tradition:"ORTHODOX_CHRISTIANITY" as const,label:ref,locator:ref,url:"/search?q="+encodeURIComponent(ref),query:ref
 }))}))
];
export function getResearchTopic(id:string){
 return topics.find(t=>t.id===id)??null;
}
type Coverage={source:TopicSource;status:"TEXT_AVAILABLE"|"PARTIAL_TEXT"|"LINK_ONLY"|"NOT_AVAILABLE"|"PROVIDER_UNAVAILABLE";evidenceIds:string[];missing:string[]};
export function quranEvidence(id:string):Evidence|null{
 const v=parseQuranId(id);
 return v?{id:v.id,kind:"QURAN_TEXT",text:v.text,truncated:false,source:quranEdition.source,url:quranEdition.url,
 locator:v.sura+":"+v.ayah,edition:quranEdition.title,language:"ar",checksum:"sha256:"+quranEdition.sha256,licenseUrl:quranEdition.licenseUrl,modelEligible:true}:null;
}
/** Only explicit editorial topic IDs; never infer or persist a visitor's religion. */
export async function researchTopic(id:string,local:typeof searchCorpus=searchCorpus,useIndex=local===searchCorpus){
 const topic=getResearchTopic(id);
 if(!topic)return null;
 const results:{coverage:Coverage;evidence:Evidence[]}[]=[];
 for(const raw of topic.sources){
  const source:TopicSource=raw;
  const coverage:Coverage={source,status:"LINK_ONLY",evidenceIds:[],missing:[]};
  let evidence:Evidence[]=[];
  if(source.kind==="QURAN"){
   const found=quranEvidence(source.id);if(found){evidence=[found];coverage.status="TEXT_AVAILABLE";}
   else coverage.status="NOT_AVAILABLE";
  }else if(source.kind==="BIBLE_REFERENCE"&&source.query){
   const ref=parseReference(source.query);
   if(!ref){coverage.status="NOT_AVAILABLE";}
   else try{
    const found=await local(source.query);
    const expected=Array.from({length:ref.endVerse-ref.verse+1},(_,i)=>ref.book+"."+ref.chapter+"."+(ref.verse+i));
    evidence=buildEvidence({...found,verses:found.verses.filter(v=>expected.includes(v.osis)),questions:[],claims:[],fragments:[]});
    coverage.missing=expected.filter(osis=>!evidence.some(e=>e.osis===osis&&!e.truncated));
    coverage.status=!evidence.length?"NOT_AVAILABLE":coverage.missing.length?"PARTIAL_TEXT":"TEXT_AVAILABLE";
   }catch{coverage.status="PROVIDER_UNAVAILABLE";}
  }
  if(useIndex&&source.kind==="BIBLE_REFERENCE"&&source.query){
   const ref=parseReference(source.query);
   if(ref)try{
    const expected=Array.from({length:ref.endVerse-ref.verse+1},(_,i)=>ref.book+"."+ref.chapter+"."+(ref.verse+i));
    for(const osis of expected)if(!evidence.some(e=>e.osis===osis&&!e.truncated)){
     const found=indexedEvidence(osis);if(found)evidence.push(found);
    }
    coverage.missing=expected.filter(osis=>!evidence.some(e=>e.osis===osis&&!e.truncated));
    coverage.status=!evidence.length?"NOT_AVAILABLE":coverage.missing.length?"PARTIAL_TEXT":"TEXT_AVAILABLE";
   }catch{/* Local published evidence remains usable. */}
  }
  coverage.evidenceIds=evidence.map(e=>e.id);
  results.push({coverage,evidence});
 }
 const unique=[...new Map(results.flatMap(r=>r.evidence).map(e=>[e.id,e])).values()];
 const evidence:Evidence[]=[];let remaining=16000;
 for(const e of unique){
  if(evidence.length>=24||e.text.length>remaining)continue;
  evidence.push(e);remaining-=e.text.length;
 }
 const available=new Set(evidence.map(e=>e.id));
 const coverage=results.map(r=>{
  const c=r.coverage;const ids=c.evidenceIds.filter(id=>available.has(id));
  return {...c,evidenceIds:ids,status:ids.length<c.evidenceIds.length?(ids.length?"PARTIAL_TEXT":"NOT_AVAILABLE"):c.status} as Coverage;
 });
 const traditions=[...new Set(coverage.filter(c=>c.evidenceIds.length).map(c=>c.source.tradition))];
 return {version:1,topic:{id:topic.id,title:topic.title,question:topic.question,comparative:topic.comparative},evidence,coverage,traditions,
 evidenceStatus:evidence.length?"EVIDENCE_FOUND":"INSUFFICIENT_EVIDENCE",answerStatus:"NOT_GENERATED"};
}
