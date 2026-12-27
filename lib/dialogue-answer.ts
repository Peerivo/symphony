import type {AnswerModel} from "./answer";
import type {DialogueResult} from "./dialogue-search";
import {compactPublicAnswer} from "./public-search";

// One optional synthesis call over the actual local ranking. No visitor-supplied
// evidence, raw private drafts, comparative excerpts or secondary model plan.
export async function explainDialogue(result:DialogueResult,model:AnswerModel){
 if(result.safety||result.comparative||result.inherited||result.answer||!result.scripture.length)return null;
 return compactPublicAnswer(result,model);
}
