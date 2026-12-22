import { deleteTask, loadState, updateTask } from "@/lib/admin/data";
import { guard, jsonError, parseBody, parseId, serverError } from "@/lib/admin/http";
import { taskPatch } from "@/lib/admin/schemas";

/** Edit a task or move it between stages (todo → doing → done). */
export async function PATCH(request: Request, ctx: RouteContext<"/api/admin/tasks/[id]">) {
  const g = await guard();
  if ("error" in g) return g.error;
  const id = parseId((await ctx.params).id);
  if (!id) return jsonError(404, "No such task.");
  const body = await parseBody(request, taskPatch);
  if ("error" in body) return body.error;
  try {
    const task = await updateTask(g.sql, id, body.data);
    if (!task) return jsonError(404, "No such task.");
    return Response.json({ success: true, task, state: await loadState(g.sql) });
  } catch (err) {
    return serverError("Update task failed", err);
  }
}

export async function DELETE(_request: Request, ctx: RouteContext<"/api/admin/tasks/[id]">) {
  const g = await guard();
  if ("error" in g) return g.error;
  const id = parseId((await ctx.params).id);
  if (!id) return jsonError(404, "No such task.");
  try {
    if (!(await deleteTask(g.sql, id))) return jsonError(404, "No such task.");
    return Response.json({ success: true, state: await loadState(g.sql) });
  } catch (err) {
    return serverError("Delete task failed", err);
  }
}
