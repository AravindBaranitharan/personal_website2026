import { jsonError, serverError } from "@/lib/admin/http";
import { isCronOrAdmin } from "@/lib/admin/integrations";
import { dispatchReminders } from "@/lib/admin/reminders";
import { getSql } from "@/lib/db";

/**
 * Reminder dispatcher. Called every 15 minutes by the `admin-remind` Vercel schedule (vercel.json) with
 * `Authorization: Bearer ${CRON_SECRET}`, and by the admin UI on load (cookie session) so reminders still go
 * out promptly between scheduled runs. Safe to call as often as you like: every reminder is claimed in the
 * database before it's sent.
 */
async function handle(request: Request) {
  const who = await isCronOrAdmin(request);
  if (!who) return jsonError(401, "Unauthorized.");
  // SameSite=Lax cookies ride along on cross-site GET navigations, so the owner's session only works with POST.
  if (who === "admin" && request.method !== "POST") return jsonError(405, "Use POST.");
  const sql = getSql();
  if (!sql) return jsonError(503, "DATABASE_URL isn't set.");
  try {
    const result = await dispatchReminders(sql);
    return Response.json({ success: true, by: who, ...result }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return serverError("Reminder dispatch failed", err);
  }
}

export const GET = handle;
export const POST = handle;
