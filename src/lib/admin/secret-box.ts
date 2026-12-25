// Encrypts small secrets (the email app password) before they're stored in the database. Server-only.
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { sessionSecret } from "./token";

function key(): Buffer | null {
  const secret = sessionSecret();
  return secret ? Buffer.from(hkdfSync("sha256", secret, "aravind-admin", "secret-box-v1", 32)) : null;
}

export function seal(plain: string): string {
  const k = key();
  if (!k) throw new Error("ADMIN_SESSION_SECRET isn't set, so secrets can't be stored.");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", k, iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64");
}

/** Returns null when the value was sealed with a different ADMIN_SESSION_SECRET or has been altered. */
export function unseal(sealed: string): string | null {
  const k = key();
  if (!k) return null;
  try {
    const raw = Buffer.from(sealed, "base64");
    const decipher = createDecipheriv("aes-256-gcm", k, raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
