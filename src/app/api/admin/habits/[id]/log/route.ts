import { loadState, logHabit } from "@/lib/admin/data";
import { guard, jsonError, parseBody, parseId, serverError } from "@/lib/admin/http";
import { habitLogInput } from "@/lib/admin/schemas";
import { addDays, dayKey } from "@/lib/admin/time";

/** Check a habit off (or skip it, or clear it) for today or a recent day. */
export async function POST(request: Request, ctx: RouteContext<"/api/admin/habits/[id]/log">) {
  const g = await guard();
  if ("error" in g) return g.error;
  const id = parseId((await ctx.params).id);
  if (!id) return jsonError(404, "No such habit.");
  const body = await parseBody(request, habitLogInput);
  if ("error" in body) return body.error;

  const today = dayKey();
  const day = body.data.day ?? today;
  if (day > today) return jsonError(400, "You can't check off the future.");
  if (day < addDays(today, -60)) return jsonError(400, "That's too far back to edit.");

  try {
    if (!(await logHabit(g.sql, id, day, body.data.status))) return jsonError(404, "No such habit.");
    return Response.json({ success: true, state: await loadState(g.sql) });
  } catch (err) {
    return serverError("Log habit failed", err);
  }
}
