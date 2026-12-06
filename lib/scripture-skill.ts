import {readSearchExpansion,reformulateQuestion,expansionCandidates,diversifyCandidates,type SearchExpansion} from "./search-expansion";
import {verifiedSemanticRanks} from "./semantic-rank";
import {getResearchTopic,researchTopic} from "./topic-research";
import {readResearchContext,type ResearchContext} from "./research-context";
import {retrieveScripture,rankCandidates,findQuoteCandidate} from "./concept-retrieval";
import {indexedEvidence,searchIndex,searchSparseVectors,synodalEdition} from "./scripture-index";
import {externalCommentaryForVerse} from "./external-commentary";
import {research} from "./research";
import {selectModelEvidence} from "./answer";
import {dialogueGoal,draftingRules} from "./dialogue-plan";
export type SkillInput={query:string;context?:ResearchContext;maxBytes?:number;topicId?:string;searchExpansion?:SearchExpansion};
export function readSkillInput(raw:unknown):SkillInput|null{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
 const x=raw as Record<string,unknown>;
 if(Object.keys(x).some(k=>!["query","context","maxBytes","topicId","searchExpansion"].includes(k))||typeof x.query!=="string"||!x.query.trim()||x.query.length>300)return null;
 if(x.topicId!==undefined&&(typeof x.topicId!=="string"||!getResearchTopic(x.topicId)))return null;
 const searchExpansion=readSearchExpansion(x.searchExpansion);
 if(!searchExpansion)return null;
 const context=readResearchContext(x.context);
 if(!context||x.maxBytes!==undefined&&(typeof x.maxBytes!=="number"||!Number.isInteger(x.maxBytes)||x.maxBytes<1000||x.maxBytes>30000))return null;
 return {query:x.query,context,searchExpansion,topicId:x.topicId as string|undefined,maxBytes:(x.maxBytes as number|undefined)??10000};
}
export async function scriptureSkill(input:SkillInput,neural?:unknown){
 if(neural!==undefined&&!verifiedSemanticRanks(neural))throw Error("invalid_dense_ranks");
 const context=input.context??{purpose:"auto",previousReferences:[]};
 const goal=dialogueGoal(input.query,context),r=retrieveScripture(input.query,context);
 const sparse=r.plan.scope==="SCRIPTURE"&&!r.plan.usedHistory&&!r.plan.explicitReferences.length?searchSparseVectors(input.query).map(v=>v.osis):[];
 const lexical=r.plan.scope==="SCRIPTURE"&&!r.plan.usedHistory?searchIndex(input.query).map(v=>v.osis):[];
 const canExpand=!input.topicId&&r.plan.scope==="SCRIPTURE"&&!r.plan.usedHistory&&!r.plan.explicitReferences.length;
 const automatic=canExpand?reformulateQuestion(input.query):[];
 const hints=canExpand?input.searchExpansion??{queries:[],references:[]}: {queries:[],references:[]};
 const expanded=expansionCandidates([...automatic,...hints.queries],hints.references);
 const quote=findQuoteCandidate(input.query,lexical)??automatic.map(q=>findQuoteCandidate(q,searchIndex(q).map(v=>v.osis))).find(Boolean)??null;
 const ranked=rankCandidates(r.plan,[],lexical,r.matches,12,quote,neural,sparse,expanded);
 const refs=canExpand&&!quote&&(hints.queries.length||hints.references.length)?diversifyCandidates(ranked,expansionCandidates(hints.queries,hints.references)):ranked;
 const empty=async()=>({verses:[],questions:[],claims:[],fragments:[]});
 const topic=input.topicId?await researchTopic(input.topicId,empty,true):null;
 const evidence=topic?topic.evidence:r.plan.scope==="COMPARATIVE_REFERENCE"?(await research(input.query,empty))?.evidence??[]:refs.flatMap(id=>{const e=indexedEvidence(id);return e?[e]:[]});
 const groups=topic?.topic.comparative?["ISLAM","ORTHODOX_CHRISTIANITY"].map(tradition=>topic.coverage.filter(c=>c.source.tradition===tradition).flatMap(c=>c.evidenceIds)):[];
 const purpose=topic?.topic.comparative?"comparison":goal;
 const selected=selectModelEvidence(input.query,evidence,groups,input.maxBytes??10000,purpose);
 const sufficient=!!selected.selected.length&&groups.every(g=>g.some(id=>selected.selected.some(e=>e.id===id)));
 const addresses=topic?[...new Set(evidence.flatMap(e=>e.osis?[e.osis]:[]))]:refs;
 return {version:1,goal:purpose,goalSource:topic?"USER_SELECTED_TOPIC":context.purpose==="auto"?"QUERY_HINT":"USER_SELECTED",usedHistory:!topic&&r.plan.usedHistory,edition:synodalEdition.id,vectorKind:topic||r.plan.scope==="COMPARATIVE_REFERENCE"||r.plan.usedHistory||r.plan.explicitReferences.length?"NOT_REQUIRED":neural===undefined?"SPARSE_TF_IDF":"SPARSE_AND_VERIFIED_DENSE",references:addresses,retrievalPlan:{automaticQueries:automatic,suggestedQueries:hints.queries,suggestedReferences:hints.references,expandedCandidates:expanded},concepts:topic?[]:r.matches.map(m=>m.label),topic:topic?.topic,coverage:topic?.coverage,requiredGroups:groups,evidence:selected.selected,modelInput:selected.input,commentaryLinks:addresses.slice(0,5).flatMap(id=>{const x=externalCommentaryForVerse(id);return x?[x]:[]}),status:sufficient?"EVIDENCE_FOUND":"INSUFFICIENT_EVIDENCE",draftingRules};
}
