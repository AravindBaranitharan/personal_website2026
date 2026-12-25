import { guardPrep, jsonError, serverError } from "@/lib/admin/http";
import { loadTopic } from "@/lib/admin/prep";

export async function GET(_request: Request, ctx: RouteContext<"/api/admin/prep/topics/[slug]">) {
  const g = await guardPrep();
  if ("error" in g) return g.error;
  try {
    const topic = await loadTopic(g.sql, (await ctx.params).slug);
    return topic ? Response.json({ success: true, topic }) : jsonError(404, "There's no topic with that name.");
  } catch (err) {
    return serverError("Load prep topic failed", err);
  }
}
