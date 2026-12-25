import { guard, jsonError, parseBody, serverError } from "@/lib/admin/http";
import { teamMessageInput } from "@/lib/admin/schemas";
import { loadTeam, sendTeamMessage } from "@/lib/admin/team";

/** Emails one person, several, or everyone on the team from the owner's account. */
export async function POST(request: Request) {
  const g = await guard();
  if ("error" in g) return g.error;
  const body = await parseBody(request, teamMessageInput, 64 * 1024);
  if ("error" in body) return body.error;
  try {
    const result = await sendTeamMessage(g.sql, body.data);
    if (!result.ok) return jsonError(result.status, result.error);
    return Response.json({ success: true, message: result.message, team: await loadTeam(g.sql) });
  } catch (err) {
    return serverError("Send team message failed", err);
  }
}
