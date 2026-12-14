import {readSearchExpansion,type SearchExpansion} from "./search-expansion";
export type ResearchOptions={searchExpansion?:SearchExpansion;consensusRounds?:number};
export function readResearchOptions(value:Record<string,unknown>):ResearchOptions|null{
 const searchExpansion=readSearchExpansion(value.searchExpansion);
 if(!searchExpansion)return null;
 const n=value.consensusRounds;
 if(n!==undefined&&(typeof n!=="number"||!Number.isInteger(n)||n<0||n>6))return null;
 return {searchExpansion,consensusRounds:n as number|undefined};
}
