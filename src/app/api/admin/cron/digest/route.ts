import { loadState } from "@/lib/admin/data";
import { getAdminMailer } from "@/lib/admin/email-account";
import { renderDigest } from "@/lib/admin/digest";
import { jsonError, serverError } from "@/lib/admin/http";
import { isCronOrAdmin } from "@/lib/admin/integrations";
import { getSql } from "@/lib/db";

/**
 * Morning digest email. Called by the `admin-digest` Vercel schedule (vercel.json) with
 * `Authorization: Bearer ${CRON_SECRET}`, or by the signed-in owner from Settings ("send digest now").
 *   ?preview=1  returns the rendered HTML instead of sending it (owner or cron).
 */
async function handle(request: Request) {
  const who = await isCronOrAdmin(request);
  if (!who) return jsonError(401, "Unauthorized.");
  const sql = getSql();
  if (!sql) return jsonError(503, "DATABASE_URL isn't set.");

  const preview = new URL(request.url).searchParams.get("preview");
  try {
    const state = await loadState(sql);
    const { subject, html, text } = renderDigest(state);
    if (preview === "1" || preview === "html") {
      return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store" } });
    }
    if (preview === "text") return new Response(text, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "private, no-store" } });
    // The session cookie is SameSite=Lax, so a cross-site link could GET this route: only POST sends for the owner.
    if (who === "admin" && request.method !== "POST") return jsonError(405, "Use POST to send the digest.");

    const mailer = await getAdminMailer(sql);
    if (!mailer) return jsonError(503, "Connect your email account in Settings first, so the digest wasn't sent.");
    const info = await mailer.transporter.sendMail({ ...mailer.mailOptions, subject, html, text });
    return Response.json({ success: true, sent: true, by: who, subject, messageId: info.messageId ?? null }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return serverError("Digest failed", err);
  }
}

// Vercel schedules call path targets with POST by default; GET is accepted too (legacy cron convention, curl).
export const GET = handle;
export const POST = handle;
