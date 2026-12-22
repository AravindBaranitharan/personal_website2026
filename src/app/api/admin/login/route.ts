import { cookies } from "next/headers";
import { jsonError, parseBody } from "@/lib/admin/http";
import { loginInput } from "@/lib/admin/schemas";
import { ADMIN_COOKIE, safeEqual, SESSION_TTL_SECONDS, sessionSecret, signSession } from "@/lib/admin/token";
import { getSql } from "@/lib/db";
import { hashIp } from "@/lib/visitor";

const MAX_FAILURES = 5; // per network per 15 minutes

/** Exchanges the owner password for a 30-day session cookie. */
export async function POST(request: Request) {
  const password = process.env.ADMIN_PASSWORD;
  const secret = sessionSecret();
  if (!password || !secret) {
    return jsonError(503, "Admin isn't configured yet. Set ADMIN_PASSWORD and ADMIN_SESSION_SECRET (32+ characters).");
  }

  const body = await parseBody(request, loginInput);
  if ("error" in body) return body.error;

  const sql = getSql();
  const ipHash = hashIp(request);
  if (sql) {
    const [{ failures }] = await sql`
      select count(*)::int as failures from admin_login_attempts
      where ip_hash = ${ipHash} and not ok and created_at > now() - interval '15 minutes'`;
    if (failures >= MAX_FAILURES) return jsonError(429, "Too many attempts. Take a breath and try again in 15 minutes.");
  }

  const ok = await safeEqual(body.data.password, password);
  if (sql) await sql`insert into admin_login_attempts (ip_hash, ok) values (${ipHash}, ${ok})`;
  if (!ok) return jsonError(401, "That's not it.");

  (await cookies()).set(ADMIN_COOKIE, await signSession(secret), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
  return Response.json({ success: true });
}
