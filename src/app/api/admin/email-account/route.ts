import { deleteEmailAccount, saveEmailAccount } from "@/lib/admin/email-account";
import { guard, jsonError, parseBody, serverError } from "@/lib/admin/http";
import { emailAccountInput } from "@/lib/admin/schemas";
import { loadTeam } from "@/lib/admin/team";

/** Checks the login with the mail server, then stores it encrypted. The password is never sent back. */
export async function POST(request: Request) {
  const g = await guard();
  if ("error" in g) return g.error;
  const body = await parseBody(request, emailAccountInput);
  if ("error" in body) return body.error;
  try {
    const result = await saveEmailAccount(g.sql, body.data);
    if (!result.ok) return jsonError(422, result.message);
    return Response.json({ success: true, team: await loadTeam(g.sql) });
  } catch (err) {
    return serverError("Save email account failed", err);
  }
}

export async function DELETE() {
  const g = await guard();
  if ("error" in g) return g.error;
  try {
    await deleteEmailAccount(g.sql);
    return Response.json({ success: true, team: await loadTeam(g.sql) });
  } catch (err) {
    return serverError("Remove email account failed", err);
  }
}
