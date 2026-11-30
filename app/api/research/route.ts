import { getResearchTopic, researchTopic } from "../../../lib/topic-research";
import { IntakeError, intakeFailure, readIntake, takeBudget } from "../../../lib/intake";
import { parseComparativeReference } from "../../../lib/interreligious";
import { research } from "../../../lib/research";
import { prepareSearchQuery } from "../../../lib/search-query";

export async function POST(request: Request) {
  try {
    const body = await readIntake(request);
    if (Object.keys(body).some(k=>k!=="query"&&k!=="topicId")||Object.keys(body).length!==1) throw new IntakeError(400,"query_invalid");
    if (typeof body.topicId === "string") {
      if(!getResearchTopic(body.topicId)) throw new IntakeError(400,"topic_invalid");
      await takeBudget("research",30);
      return Response.json(await researchTopic(body.topicId), {headers:{"cache-control":"no-store"}});
    }
    if (typeof body.query !== "string" || (!parseComparativeReference(body.query) && !prepareSearchQuery(body.query))) throw new IntakeError(400, "query_invalid");
    await takeBudget("research", 30);
    const pack = await research(body.query);
    return Response.json(pack, { headers: { "cache-control": "no-store" } });
  } catch (error) { return intakeFailure(error); }
}
