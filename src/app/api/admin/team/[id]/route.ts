import { guard, jsonError, parseBody, parseId, serverError } from "@/lib/admin/http";
import { teamMemberInput } from "@/lib/admin/schemas";
import { deleteMember, loadTeam, updateMember } from "@/lib/admin/team";

export async function PATCH(request: Request, ctx: RouteContext<"/api/admin/team/[id]">) {
  const g = await guard();
  if ("error" in g) return g.error;
  const id = parseId((await ctx.params).id);
  if (!id) return jsonError(400, "Bad id.");
  const body = await parseBody(request, teamMemberInput);
  if ("error" in body) return body.error;
  try {
    const result = await updateMember(g.sql, id, body.data);
    if (result === "missing") return jsonError(404, "That person isn't on the team any more.");
    if (result === "taken") return jsonError(409, "Someone else on the team already has that address.");
    return Response.json({ success: true, team: await loadTeam(g.sql) });
  } catch (err) {
    return serverError("Update team member failed", err);
  }
}

export async function DELETE(_request: Request, ctx: RouteContext<"/api/admin/team/[id]">) {
  const g = await guard();
  if ("error" in g) return g.error;
  const id = parseId((await ctx.params).id);
  if (!id) return jsonError(400, "Bad id.");
  try {
    if (!(await deleteMember(g.sql, id))) return jsonError(404, "That person isn't on the team any more.");
    return Response.json({ success: true, team: await loadTeam(g.sql) });
  } catch (err) {
    return serverError("Remove team member failed", err);
  }
}
