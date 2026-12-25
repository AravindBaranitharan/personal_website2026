import { cookies } from "next/headers";
import { ADMIN_COOKIE, PREP_COOKIE, safeEqual, sessionSecret, verifySession } from "./token";

/** Full session check for route handlers and server code. Proxy only does an optimistic redirect; this is the real gate. */
export async function isAdmin(): Promise<boolean> {
  const jar = await cookies();
  return verifySession(jar.get(ADMIN_COOKIE)?.value, sessionSecret());
}

/** True when the prep section's PIN was entered in this browser within the last 12 hours. */
export async function isPrepUnlocked(): Promise<boolean> {
  const jar = await cookies();
  return verifySession(jar.get(PREP_COOKIE)?.value, sessionSecret(), Date.now(), "prep");
}

/**
 * True when the request carries ADMIN_API_TOKEN, as `Authorization: Bearer …` or (for calendar apps that
 * can't send headers) a `?token=` query parameter. The calendar feed accepts both; the MCP endpoint is header only.
 */
export async function hasApiToken(request: Request, { allowQuery = false } = {}): Promise<boolean> {
  const expected = process.env.ADMIN_API_TOKEN;
  if (!expected || expected.length < 24) return false;
  const header = request.headers.get("authorization") ?? "";
  let token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token && allowQuery) token = new URL(request.url).searchParams.get("token") ?? "";
  return token ? safeEqual(token, expected) : false;
}

export function unauthorized() {
  return Response.json({ success: false, message: "Sign in first." }, { status: 401 });
}
