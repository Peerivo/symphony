import {configuredAzbyka} from "../../../lib/azbyka-provider";
import {withAzbyka,isDepth} from "../../../lib/federated-research";
import { getResearchTopic, researchTopic } from "../../../lib/topic-research";
import { IntakeError, intakeFailure, readIntake, takeBudget } from "../../../lib/intake";
import { parseComparativeReference } from "../../../lib/interreligious";
import { research } from "../../../lib/research";
import { prepareSearchQuery } from "../../../lib/search-query";

export async function POST(request: Request) {
  try {
    const body = await readIntake(request);
    if (Object.keys(body).some(k=>!["query","topicId","depth"].includes(k))||Number("query" in body)+Number("topicId" in body)!==1||(body.depth!==undefined&&!isDepth(body.depth))) throw new IntakeError(400,"query_invalid");
    const depth=isDepth(body.depth)?body.depth:"compact";
    const provider=configuredAzbyka(()=>takeBudget("azbyka",6));
    if (typeof body.topicId === "string") {
      if(!getResearchTopic(body.topicId)) throw new IntakeError(400,"topic_invalid");
      await takeBudget("research",30);
      const pack=await researchTopic(body.topicId);
      if(!pack)throw new IntakeError(400,"topic_invalid");
      return Response.json(await withAzbyka(pack,pack.topic.question,depth,provider,pack.coverage.filter(c=>c.source.kind==="BIBLE_REFERENCE").map(c=>c.source.label)), {headers:{"cache-control":"no-store"}});
    }
    if (typeof body.query !== "string" || (!parseComparativeReference(body.query) && !prepareSearchQuery(body.query))) throw new IntakeError(400, "query_invalid");
    await takeBudget("research", 30);
    const pack = await research(body.query);
    return Response.json(pack?await withAzbyka(pack,body.query,depth,provider):null, { headers: { "cache-control": "no-store" } });
  } catch (error) { return intakeFailure(error); }
}
