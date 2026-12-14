import type {Prisma} from "@prisma/client";
import {concepts} from "./scripture-concepts";
import {db} from "./db";
import {publicPassageWhere,publicInterpretationWhere,publicClaimWhere,publicQuestionWhere} from "./publication";
import {indexedEvidence,indexedVerse} from "./scripture-index";
import {buildEvidence,type Evidence} from "./research";
import type {Discovery,Expansion,ExpandReference} from "./recursive-research";

function scripture(v:NonNullable<Awaited<ReturnType<typeof publishedRoot>>>){
 return buildEvidence({verses:[v],questions:[],claims:[],fragments:[]})[0];
}
function publishedRoot(osis:string,tx:Prisma.TransactionClient){
 return tx.verse.findFirst({where:{osis,passage:{is:publicPassageWhere}},include:{passage:{include:{source:true,work:{include:{corpus:true}}}}}});
}
export async function publishedKnowledge(osis:string,signal:AbortSignal):Promise<Expansion>{
 return db.$transaction(async tx=>{
 await tx.$executeRaw`SET TRANSACTION READ ONLY`;
 await tx.$executeRaw`SET LOCAL statement_timeout = '1000ms'`;
 const root=await publishedRoot(osis,tx);if(!root||signal.aborted)return {evidence:[],links:[]};
 const id=root.passageId;
 const [neighbors,interpretations,questions,claims,edges]=await Promise.all([
  tx.verse.findMany({where:{book:root.book,chapter:root.chapter,verse:{gte:Math.max(1,root.verse-2),lte:root.verse+2},passage:{is:{...publicPassageWhere,workId:root.passage.workId}}},include:{passage:{include:{source:true,work:{include:{corpus:true}}}}},orderBy:{verse:"asc"},take:5}),
  tx.interpretation.findMany({where:{passageId:id,...publicInterpretationWhere},include:{sourceFragment:{include:{source:true,speaker:true}}},orderBy:{id:"asc"},take:4}),
  tx.questionPassage.findMany({where:{passageId:id,question:{is:publicQuestionWhere}},include:{question:{include:{passages:{where:{passage:{is:publicPassageWhere}},include:{passage:{select:{verse:true}}},orderBy:[{relevance:"desc"},{passageId:"asc"}],take:4}}}},orderBy:[{relevance:"desc"},{questionId:"asc"}],take:3}),
  tx.claimPassage.findMany({where:{passageId:id,claim:{is:publicClaimWhere}},include:{claim:{include:{passages:{where:{passage:{is:publicPassageWhere}},include:{passage:{select:{verse:true}}},orderBy:[{relevance:"desc"},{passageId:"asc"}],take:4}}}},orderBy:[{relevance:"desc"},{claimId:"asc"}],take:3}),
  tx.knowledgeLink.findMany({where:{kind:{in:["PARALLEL_TO","REFERENCES","CITES"]},OR:[{fromType:"Passage",fromId:id,toType:"Passage"},{toType:"Passage",toId:id,fromType:"Passage"}]},orderBy:[{weight:"desc"},{id:"asc"}],take:6}),
 ]);
 if(signal.aborted)return {evidence:[],links:[]};
 const linkedIds=edges.map(e=>e.fromId===id?e.toId:e.fromId);
 const linked=linkedIds.length?await tx.verse.findMany({where:{passageId:{in:linkedIds},passage:{is:publicPassageWhere}},select:{osis:true},orderBy:{osis:"asc"},take:6}):[];
 const evidence:Evidence[]=[root].flatMap(v=>{const e=scripture(v);return e?[e]:[]});
 for(const i of interpretations){
  const f=i.sourceFragment;if(!f)continue;
  const [e]=buildEvidence({verses:[],questions:[],claims:[],fragments:[{...f,passage:null}]});
  if(e)evidence.push({...e,osis,attribution:i.sourceFragment?.speaker?.name??e.attribution});
 }
 evidence.push(...neighbors.filter(v=>v.osis!==osis).flatMap(v=>{const e=scripture(v);return e?[e]:[]}));
 const links:Discovery[]=[...linked.map(v=>v.osis),...questions.flatMap(q=>q.question.passages.flatMap(p=>p.passage.verse?[p.passage.verse.osis]:[])),...claims.flatMap(q=>q.claim.passages.flatMap(p=>p.passage.verse?[p.passage.verse.osis]:[]))].filter(r=>r!==osis).map(osis=>({osis,relation:"PUBLISHED_GRAPH"}));
 return {evidence,links:[...new Map(links.map(l=>[l.osis,l])).values()],provider:"DATABASE" as const};
 },{maxWait:500,timeout:2500});
}
export function recursiveResolver(useIndex:boolean,useDatabase:boolean):ExpandReference{
 return async(osis,signal)=>{
  // DB context uses the exact work; never splice file neighbors into an existing DB edition.
  let dbUnavailable=false;
  if(useDatabase){
   try{const data=await publishedKnowledge(osis,signal);
   if(data.evidence.length||!useIndex||signal.aborted)return data;}catch(error){if(!useIndex||signal.aborted)throw error;dbUnavailable=true;}
  }
  if(!useIndex||signal.aborted)return {evidence:[],links:[]};
  const v=indexedVerse(osis);if(!v)return {evidence:[],links:[]};
  const refs=[osis,...[-1,1,-2,2].map(n=>v.book+"."+v.chapter+"."+(v.number+n))];
  const matches=concepts.filter(c=>(c.refs as readonly string[]).includes(osis));
  const links:Discovery[]=matches.flatMap(c=>[...c.refs,...c.related.flatMap(id=>concepts.find(x=>x.id===id)?.refs.slice(0,1)??[])].filter(r=>r!==osis).map(osis=>({osis,relation:"CONCEPT_LINK" as const,sourceId:c.id})));
  return {evidence:refs.flatMap(r=>{const e=indexedEvidence(r);return e?[e]:[]}),links:[...new Map(links.map(l=>[l.osis,l])).values()].slice(0,3),provider:dbUnavailable?"INDEX_DB_UNAVAILABLE":"INDEX"};
 };
}
