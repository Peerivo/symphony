import {knownAnswer,expandedKnownQuestionCatalog} from "../lib/known-answers";
const args=process.argv.slice(2);
if(!args.length){
 console.log(JSON.stringify({version:1,instructions:"Match meaning, not wording. Pick a catalogue ID only if the question expresses the same intent; abstain for new, compound, or ambiguous questions. Do not generate an answer or infer personal attributes. A selected ID is a hypothesis, not editorial approval.",questions:expandedKnownQuestionCatalog()},null,2));
}else{
 const input=JSON.parse(args[0]);
 if(!input||typeof input.query!=="string"||input.query.length>300||(input.id!==undefined&&typeof input.id!=="string")||Object.keys(input).some(k=>!["query","id"].includes(k)))throw Error("invalid input");
 console.log(JSON.stringify({query:input.query,result:knownAnswer(input.query,undefined,input.id)},null,2));
}
