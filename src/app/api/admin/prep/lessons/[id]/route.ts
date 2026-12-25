import { guardPrep, jsonError, parseBody, parseId, serverError } from "@/lib/admin/http";
import { loadPrep, updateLesson } from "@/lib/admin/prep";
import { prepLessonPatch } from "@/lib/admin/prep-schemas";

/** Marks a lesson done or not done, or saves its notes. */
export async function PATCH(request: Request, ctx: RouteContext<"/api/admin/prep/lessons/[id]">) {
  const g = await guardPrep();
  if ("error" in g) return g.error;
  const id = parseId((await ctx.params).id);
  if (!id) return jsonError(400, "Bad id.");
  const body = await parseBody(request, prepLessonPatch, 40 * 1024);
  if ("error" in body) return body.error;
  try {
    if (!(await updateLesson(g.sql, id, body.data))) return jsonError(404, "That lesson isn't there any more.");
    return Response.json({ success: true, prep: await loadPrep(g.sql) });
  } catch (err) {
    return serverError("Update prep lesson failed", err);
  }
}
