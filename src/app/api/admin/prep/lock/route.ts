import { cookies } from "next/headers";
import { guard, jsonError, parseBody, serverError } from "@/lib/admin/http";
import { loadPrep } from "@/lib/admin/prep";
import { prepPinInput } from "@/lib/admin/prep-schemas";
import { PREP_COOKIE, PREP_TTL_SECONDS, safeEqual, sessionSecret, signSession } from "@/lib/admin/token";
import { hashIp } from "@/lib/visitor";

const MAX_FAILURES = 5; // per network per 15 minutes

/** Opens the prep section for 12 hours in exchange for the PIN. */
export async function POST(request: Request) {
  const g = await guard();
  if ("error" in g) return g.error;
  const pin = process.env.ADMIN_PREP_PIN;
  const secret = sessionSecret();
  if (!pin || !secret) return jsonError(503, "No PIN is set. Add ADMIN_PREP_PIN (6 digits) to the environment.");
  const body = await parseBody(request, prepPinInput);
  if ("error" in body) return body.error;

  try {
    // Shares the login attempts table; the prefix keeps wrong PINs from locking the owner out of logging in.
    const who = `prep:${hashIp(request)}`;
    const [{ failures }] = await g.sql`
      select count(*)::int as failures from admin_login_attempts
      where ip_hash = ${who} and not ok and created_at > now() - interval '15 minutes'`;
    if (failures >= MAX_FAILURES) return jsonError(429, "Too many wrong PINs. Try again in 15 minutes.");
    const ok = await safeEqual(body.data.pin, pin);
    await g.sql`insert into admin_login_attempts (ip_hash, ok) values (${who}, ${ok})`;
    if (!ok) return jsonError(403, "Wrong PIN. Try again.");

    const prep = await loadPrep(g.sql);
    (await cookies()).set(PREP_COOKIE, await signSession(secret, Date.now(), "prep"), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: PREP_TTL_SECONDS,
    });
    return Response.json({ success: true, prep });
  } catch (err) {
    return serverError("Unlock prep failed", err);
  }
}

/** Locks it again. */
export async function DELETE() {
  const g = await guard();
  if ("error" in g) return g.error;
  (await cookies()).delete(PREP_COOKIE);
  return Response.json({ success: true });
}
