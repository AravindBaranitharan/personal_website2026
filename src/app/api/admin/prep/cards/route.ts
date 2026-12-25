import { guardPrep, jsonError, parseBody, serverError } from "@/lib/admin/http";
import { loadCards, loadPrep, reviewCard } from "@/lib/admin/prep";
import { prepReviewInput } from "@/lib/admin/prep-schemas";

/** Interview questions: ?mode=due (spaced repetition) or ?mode=mock (random mix). */
export async function GET(request: Request) {
  const g = await guardPrep();
  if ("error" in g) return g.error;
  const mode = new URL(request.url).searchParams.get("mode") === "mock" ? "mock" : "due";
  try {
    return Response.json({ success: true, cards: await loadCards(g.sql, { mode, limit: mode === "mock" ? 10 : 30 }) });
  } catch (err) {
    return serverError("Load prep questions failed", err);
  }
}

export async function POST(request: Request) {
  const g = await guardPrep();
  if ("error" in g) return g.error;
  const body = await parseBody(request, prepReviewInput);
  if ("error" in body) return body.error;
  try {
    const due = await reviewCard(g.sql, body.data);
    if (!due) return jsonError(404, "That question isn't there any more.");
    return Response.json({ success: true, due, prep: await loadPrep(g.sql) });
  } catch (err) {
    return serverError("Review prep question failed", err);
  }
}
