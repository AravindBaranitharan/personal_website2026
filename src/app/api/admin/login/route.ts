import { cookies } from "next/headers";
import { jsonError, parseBody, serverError } from "@/lib/admin/http";
import { loginInput } from "@/lib/admin/schemas";
import { ADMIN_COOKIE, safeEqual, SESSION_TTL_SECONDS, sessionSecret, signSession } from "@/lib/admin/token";
import { getSql } from "@/lib/db";
import { hashIp } from "@/lib/visitor";

const MAX_FAILURES = 5; // per network per 15 minutes
const MAX_FAILURES_TOTAL = 30; // per 24 hours across networks the owner has never logged in from

/** Exchanges the owner PIN for a 30-day session cookie. */
export async function POST(request: Request) {
  const pin = process.env.ADMIN_PIN;
  const secret = sessionSecret();
  const sql = getSql();
  // A PIN is only safe with the attempt limits, so without a database nobody gets in.
  if (!pin || !/^\d{6}$/.test(pin) || !secret || !sql) {
    return jsonError(503, "Admin isn't configured yet. Set ADMIN_PIN (6 digits), ADMIN_SESSION_SECRET (32+ characters) and DATABASE_URL.");
  }

  const body = await parseBody(request, loginInput);
  if ("error" in body) return body.error;

  try {
    const who = hashIp(request);
    // Recorded as a failure before counting, so a burst of parallel guesses can't slip past the limit.
    const [{ at }] = await sql`
      insert into admin_login_attempts (ip_hash, ok) values (${who}, false) returning created_at::text as at`;
    const [{ here, total, known }] = await sql`
      select
        count(*) filter (where ip_hash = ${who} and not ok and created_at > now() - interval '15 minutes')::int as here,
        count(*) filter (where not ok and created_at > now() - interval '24 hours')::int as total,
        coalesce(bool_or(ip_hash = ${who} and ok), false) as known
      from admin_login_attempts where ip_hash not like 'prep:%'`;

    if (here > MAX_FAILURES || (!known && total > MAX_FAILURES_TOTAL)) {
      // Refused without checking the PIN, so it doesn't count as a guess.
      await sql`delete from admin_login_attempts where ip_hash = ${who} and not ok and created_at = ${at}::timestamptz`;
      return jsonError(429, here > MAX_FAILURES ? "Too many wrong PINs. Try again in 15 minutes." : "Too many wrong PINs today. Try again later, or from a network you've used before.");
    }

    if (!(await safeEqual(body.data.pin, pin))) return jsonError(401, "Wrong PIN. Try again.");
    await sql`update admin_login_attempts set ok = true where ip_hash = ${who} and created_at = ${at}::timestamptz`;

    (await cookies()).set(ADMIN_COOKIE, await signSession(secret), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_TTL_SECONDS,
    });
    return Response.json({ success: true });
  } catch (err) {
    return serverError("Login failed", err);
  }
}
