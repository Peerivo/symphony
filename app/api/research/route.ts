import { IntakeError, intakeFailure, readIntake, takeBudget } from "../../../lib/intake";
import { research } from "../../../lib/research";
import { prepareSearchQuery } from "../../../lib/search-query";

export async function POST(request: Request) {
  try {
    const body = await readIntake(request);
    if (typeof body.query !== "string" || !prepareSearchQuery(body.query)) throw new IntakeError(400, "query_invalid");
    await takeBudget("research", 30);
    const pack = await research(body.query);
    return Response.json(pack, { headers: { "cache-control": "no-store" } });
  } catch (error) { return intakeFailure(error); }
}
