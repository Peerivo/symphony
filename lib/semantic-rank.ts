import {indexedVerse,synodalEdition} from "./scripture-index";
export type SemanticRank={modelId:string;sourceSha256:string;candidates:{osis:string;score:number}[]};
/** Internal boundary for a future local embedding/reranking service. No network or model calls. */
export function verifiedSemanticRanks(raw:unknown):string[]|null{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
 const x=raw as Record<string,unknown>;
 if(Object.keys(x).sort().join(",")!=="candidates,modelId,sourceSha256"||typeof x.modelId!=="string"||!x.modelId.trim()||x.modelId.length>120||x.sourceSha256!==synodalEdition.sha256||!Array.isArray(x.candidates)||x.candidates.length>50)return null;
 const seen=new Set<string>(),rows:{osis:string;score:number}[]=[];
 for(const rawCandidate of x.candidates){
  if(!rawCandidate||typeof rawCandidate!=="object"||Array.isArray(rawCandidate))return null;
  const c=rawCandidate as Record<string,unknown>;
  if(Object.keys(c).sort().join(",")!=="osis,score"||typeof c.osis!=="string"||typeof c.score!=="number"||!Number.isFinite(c.score)||c.score< -1||c.score>1||seen.has(c.osis)||!indexedVerse(c.osis))return null;
  seen.add(c.osis);rows.push({osis:c.osis,score:c.score});
 }
 return rows.sort((a,b)=>b.score-a.score).slice(0,12).map(c=>c.osis);
}
