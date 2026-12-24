import { deleteHabit, loadState, updateHabit } from "@/lib/admin/data";
import { guard, jsonError, parseBody, parseId, serverError } from "@/lib/admin/http";
import { habitPatch } from "@/lib/admin/schemas";

export async function PATCH(request: Request, ctx: RouteContext<"/api/admin/habits/[id]">) {
  const g = await guard();
  if ("error" in g) return g.error;
  const id = parseId((await ctx.params).id);
  if (!id) return jsonError(404, "No such habit.");
  const body = await parseBody(request, habitPatch);
  if ("error" in body) return body.error;
  try {
    if (!(await updateHabit(g.sql, id, body.data))) return jsonError(404, "No such habit.");
    return Response.json({ success: true, state: await loadState(g.sql) });
  } catch (err) {
    return serverError("Update habit failed", err);
  }
}

export async function DELETE(_request: Request, ctx: RouteContext<"/api/admin/habits/[id]">) {
  const g = await guard();
  if ("error" in g) return g.error;
  const id = parseId((await ctx.params).id);
  if (!id) return jsonError(404, "No such habit.");
  try {
    if (!(await deleteHabit(g.sql, id))) return jsonError(404, "No such habit.");
    return Response.json({ success: true, state: await loadState(g.sql) });
  } catch (err) {
    return serverError("Delete habit failed", err);
  }
}
