import {azbykaDiscoveryLinks,azbykaSiteSearch} from "./azbyka-discovery";
import {consensusSearch} from "./consensus-search";
import {readResearchOptions} from "./research-options";
import {expandResearch} from "./recursive-research";
import {recursiveResolver} from "./recursive-knowledge";
import {isDepth,type ResearchDepth} from "./federated-research";
import type {SearchExpansion} from "./search-expansion";
import {verifiedSemanticRanks} from "./semantic-rank";
import {getResearchTopic,researchTopic} from "./topic-research";
import {readResearchContext,type ResearchContext} from "./research-context";
import {retrieveScripture} from "./concept-retrieval";
import {indexedEvidence,synodalEdition} from "./scripture-index";
import {externalCommentaryForVerse} from "./external-commentary";
import {research} from "./research";
import {selectModelEvidence} from "./answer";
import {dialogueGoal,draftingRules} from "./dialogue-plan";
export type SkillInput={query:string;context?:ResearchContext;maxBytes?:number;topicId?:string;searchExpansion?:SearchExpansion;depth?:ResearchDepth;consensusRounds?:number};
export function readSkillInput(raw:unknown):SkillInput|null{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
 const x=raw as Record<string,unknown>;
 if(Object.keys(x).some(k=>!["query","context","maxBytes","topicId","searchExpansion","depth","consensusRounds"].includes(k))||typeof x.query!=="string"||!x.query.trim()||x.query.length>300)return null;
 if(x.depth!==undefined&&!isDepth(x.depth))return null;
 if(x.topicId!==undefined&&(typeof x.topicId!=="string"||!getResearchTopic(x.topicId)))return null;
 const options=readResearchOptions(x);
 if(!options)return null;
 const {searchExpansion,consensusRounds}=options;
 const context=readResearchContext(x.context);
 if(!context||x.maxBytes!==undefined&&(typeof x.maxBytes!=="number"||!Number.isInteger(x.maxBytes)||x.maxBytes<1000||x.maxBytes>30000))return null;
 return {query:x.query,context,searchExpansion,consensusRounds,depth:x.depth as ResearchDepth|undefined,topicId:x.topicId as string|undefined,maxBytes:(x.maxBytes as number|undefined)??10000};
}
export async function scriptureSkill(input:SkillInput,neural?:unknown){
 if(neural!==undefined&&!verifiedSemanticRanks(neural))throw Error("invalid_dense_ranks");
 const context=input.context??{purpose:"auto",previousReferences:[]};
 const goal=dialogueGoal(input.query,context);
 const r=retrieveScripture(input.query,context,[],12,{semantic:neural,searchExpansion:input.topicId?undefined:input.searchExpansion});
 const consensus=!input.topicId&&input.consensusRounds!==undefined?consensusSearch(input.query,input.consensusRounds,r):undefined;
 const refs=consensus?.references??r.references;
 const empty=async()=>({verses:[],questions:[],claims:[],fragments:[]});
 const topic=input.topicId?await researchTopic(input.topicId,empty,true):null;
 const initial=topic?topic.evidence:r.plan.scope==="COMPARATIVE_REFERENCE"?(await research(input.query,empty))?.evidence??[]:refs.flatMap(id=>{const e=indexedEvidence(id);return e?[e]:[]});
 const expanded=await expandResearch(initial,refs,topic||r.plan.scope==="COMPARATIVE_REFERENCE"?"compact":input.depth??"compact",recursiveResolver(true,false));
 const evidence=expanded.evidence;
 const groups=topic?.topic.comparative?["ISLAM","ORTHODOX_CHRISTIANITY"].map(tradition=>topic.coverage.filter(c=>c.source.tradition===tradition).flatMap(c=>c.evidenceIds)):[];
 const purpose=topic?.topic.comparative?"comparison":goal;
 const selected=selectModelEvidence(input.query,evidence,groups,input.maxBytes??10000,purpose);
 const sufficient=!!selected.selected.length&&groups.every(g=>g.some(id=>selected.selected.some(e=>e.id===id)));
 const addresses=topic?[...new Set(evidence.flatMap(e=>e.osis?[e.osis]:[]))]:refs;
 return {version:1,goal:purpose,goalSource:topic?"USER_SELECTED_TOPIC":context.purpose==="auto"?"QUERY_HINT":"USER_SELECTED",usedHistory:!topic&&r.plan.usedHistory,edition:synodalEdition.id,vectorKind:topic||r.plan.scope==="COMPARATIVE_REFERENCE"||r.plan.usedHistory||r.plan.explicitReferences.length?"NOT_REQUIRED":neural===undefined?"SPARSE_TF_IDF":"SPARSE_AND_VERIFIED_DENSE",references:addresses,azbykaDiscovery:azbykaDiscoveryLinks(addresses),azbykaSiteSearch,recursive:expanded.trace,consensus,retrievalPlan:r.retrievalPlan,concepts:topic?[]:r.matches.map(m=>m.label),topic:topic?.topic,coverage:topic?.coverage,requiredGroups:groups,evidence:selected.selected,modelInput:selected.input,commentaryLinks:addresses.slice(0,5).flatMap(id=>{const x=externalCommentaryForVerse(id);return x?[x]:[]}),status:sufficient?"EVIDENCE_FOUND":"INSUFFICIENT_EVIDENCE",draftingRules};
}
