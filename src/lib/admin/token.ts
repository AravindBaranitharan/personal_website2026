// Signed, expiring session tokens for the single-owner admin app.
// Pure Web Crypto (no next/headers) so both src/proxy.ts and route handlers can use it.

export const ADMIN_COOKIE = "ar_admin";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

/** Proof that the prep section's PIN was entered. Only counts alongside a signed-in ADMIN_COOKIE. */
export const PREP_COOKIE = "ar_prep";
export const PREP_TTL_SECONDS = 60 * 60 * 12;

type Subject = "owner" | "prep";

const encoder = new TextEncoder();

function b64url(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = "";
  for (const b of arr) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64url(s: string): Uint8Array {
  const padded = s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (s.length % 4)) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** The HMAC secret, or null when the admin app isn't configured (it then refuses every login). */
export function sessionSecret(): string | null {
  const secret = process.env.ADMIN_SESSION_SECRET;
  return secret && secret.length >= 32 ? secret : null;
}

async function hmacKey(secret: string) {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export async function signSession(secret: string, now = Date.now(), sub: Subject = "owner"): Promise<string> {
  const payload = b64url(encoder.encode(JSON.stringify({ sub, exp: Math.floor(now / 1000) + (sub === "prep" ? PREP_TTL_SECONDS : SESSION_TTL_SECONDS) })));
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(secret), encoder.encode(payload));
  return `${payload}.${b64url(sig)}`;
}

/** True when the token carries a valid signature and hasn't expired. */
export async function verifySession(token: string | undefined, secret: string | null, now = Date.now(), sub: Subject = "owner"): Promise<boolean> {
  if (!token || !secret) return false;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return false;
  try {
    const ok = await crypto.subtle.verify("HMAC", await hmacKey(secret), fromB64url(sig) as BufferSource, encoder.encode(payload));
    if (!ok) return false;
    const data = JSON.parse(new TextDecoder().decode(fromB64url(payload))) as { sub?: string; exp?: number };
    return data.sub === sub && typeof data.exp === "number" && data.exp * 1000 > now;
  } catch {
    return false;
  }
}

/** Constant-time string comparison via HMAC digests, so length and content don't leak through timing. */
export async function safeEqual(a: string, b: string): Promise<boolean> {
  const key = await hmacKey("ar-admin-compare");
  const [x, y] = await Promise.all([
    crypto.subtle.sign("HMAC", key, encoder.encode(a)),
    crypto.subtle.sign("HMAC", key, encoder.encode(b)),
  ]);
  const ax = new Uint8Array(x);
  const ay = new Uint8Array(y);
  let diff = 0;
  for (let i = 0; i < ax.length; i++) diff |= ax[i] ^ ay[i];
  return diff === 0;
}
