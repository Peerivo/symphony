import {normalizeSearchText} from "./search-query";
export type RankedQuestion={id:string;question:string;score:number};
type Contrast={id:string;groups:string[][]};
const contrasts:Contrast[]=[
 {id:"AP15",groups:[["евхарист","причаст","литург","хлеб","вин"],["символ","знак","памят","воспомин","тел","кров"]]},
 {id:"AP16",groups:[["крещ","купел","омовен"],["символ","знак","обряд","меня","показыв"]]},
 {id:"AP25",groups:[["рукополож","преемств","епископ"],["цеп","апостол","ученик","преемств"]]},
 {id:"AP20",groups:[["мощ","остан","реликв"],["почит","прикладыв","свят","правед","поклон"]]},
 {id:"P04",groups:[["осужд","приговор","суд","недостат"],["люд","ближ","чуж","окружа"]]},
 {id:"AP07",groups:[["наказан","мук","ад","страдан"],["вечн","небыти","уничтож","грех"]]},
 {id:"AP17",groups:[["крещ","крест"],["умерш","скончал","покой","мертв"]]},
 {id:"AP27",groups:[["молит","молить","просит","помин"],["умерш","усопш","покой","скончал","живых","мертв"]]}
];
/** A local contrast cue can reorder an existing shortlist, not establish equivalence. */
export function contrastQuestions(question:string,candidates:readonly RankedQuestion[]){
 const tokens=normalizeSearchText(question).split(" ");
 const hits=contrasts.filter(c=>c.groups.every(g=>g.some(prefix=>tokens.some(t=>t.startsWith(prefix)))));
 const present=hits.filter(h=>candidates.some(c=>c.id===h.id));
 if(hits.length!==1||present.length!==1)return {mode:"UNCHANGED" as const,candidates:[...candidates],cueIds:hits.map(x=>x.id)};
 const id=present[0].id;
 return {mode:"CONTRAST_HINT" as const,candidates:[...candidates.filter(c=>c.id===id),...candidates.filter(c=>c.id!==id)],cueIds:[id]};
}
