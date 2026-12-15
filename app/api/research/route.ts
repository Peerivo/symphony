import {searchPatristicTexts} from "../../../lib/patristic-texts";
import {patristicCatalogueLinks} from "../../../lib/patristic-catalogue";
import {safeKnownAnswer} from "../../../lib/known-question-verifier";
import {readResearchOptions} from "../../../lib/research-options";
import {configuredAzbyka} from "../../../lib/azbyka-provider";
import {withAzbyka,isDepth} from "../../../lib/federated-research";
import { getResearchTopic, researchTopic } from "../../../lib/topic-research";
import { IntakeError, intakeFailure, readIntake, takeBudget } from "../../../lib/intake";
import { parseComparativeReference } from "../../../lib/interreligious";
import {contextualResearch} from "../../../lib/contextual-research";
import {readResearchContext,compileResearchContext} from "../../../lib/research-context";
import { prepareSearchQuery } from "../../../lib/search-query";

export async function POST(request: Request) {
  try {
    const body = await readIntake(request);
    if (Object.keys(body).some(k=>!["query","topicId","depth","context","searchExpansion","consensusRounds"].includes(k))||Number("query" in body)+Number("topicId" in body)!==1||(body.depth!==undefined&&!isDepth(body.depth))) throw new IntakeError(400,"query_invalid");
    const context=readResearchContext(body.context);
    const options=readResearchOptions(body);
    if(!options||("topicId" in body&&(body.searchExpansion!==undefined||body.consensusRounds!==undefined)))throw new IntakeError(400,"search_options_invalid");
    if(!context||("topicId" in body&&body.context!==undefined))throw new IntakeError(400,"context_invalid");
    const depth=isDepth(body.depth)?body.depth:"compact";
    const provider=configuredAzbyka(()=>takeBudget("azbyka",6));
    if (typeof body.topicId === "string") {
      if(!getResearchTopic(body.topicId)) throw new IntakeError(400,"topic_invalid");
      await takeBudget("research",30);
      const pack=await researchTopic(body.topicId);
      if(!pack)throw new IntakeError(400,"topic_invalid");
      return Response.json(await withAzbyka(pack,pack.topic.question,depth,provider,pack.coverage.filter(c=>c.source.kind==="BIBLE_REFERENCE").map(c=>c.source.label)), {headers:{"cache-control":"no-store"}});
    }
    if (typeof body.query !== "string" || body.query.length>300 || !body.query.trim() || (!parseComparativeReference(body.query) && !prepareSearchQuery(body.query)&&!compileResearchContext(body.query,context).usedHistory)) throw new IntakeError(400, "query_invalid");
    await takeBudget("research", 30);
    const known=body.searchExpansion===undefined&&body.consensusRounds===undefined?safeKnownAnswer(body.query,context):null;
    if(known?.status==="KNOWN_EDITORIAL_DRAFT")return Response.json({knownAnswer:known,patristicTexts:searchPatristicTexts(known.question,known.references,3),patristicCatalogue:patristicCatalogueLinks(known.references),evidence:known.evidence,evidenceStatus:"EVIDENCE_FOUND",indexStatus:"AVAILABLE"},{headers:{"cache-control":"no-store"}});
    const pack = await contextualResearch(body.query,context,depth,provider,undefined,undefined,options);
    return Response.json(known?{...pack,knownAnswer:known}:pack, { headers: { "cache-control": "no-store" } });
  } catch (error) { return intakeFailure(error); }
}
