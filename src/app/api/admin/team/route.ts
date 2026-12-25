import { guard, parseBody, serverError } from "@/lib/admin/http";
import { teamMembersInput } from "@/lib/admin/schemas";
import { addMembers, loadTeam } from "@/lib/admin/team";

export async function GET() {
  const g = await guard();
  if ("error" in g) return g.error;
  try {
    return Response.json({ success: true, team: await loadTeam(g.sql) });
  } catch (err) {
    return serverError("Load team failed", err);
  }
}

export async function POST(request: Request) {
  const g = await guard();
  if ("error" in g) return g.error;
  const body = await parseBody(request, teamMembersInput);
  if ("error" in body) return body.error;
  try {
    await addMembers(g.sql, body.data.members);
    return Response.json({ success: true, team: await loadTeam(g.sql) }, { status: 201 });
  } catch (err) {
    return serverError("Add team members failed", err);
  }
}
