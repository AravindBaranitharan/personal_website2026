// Shared plumbing for the reminder and connector layer: who may call the scheduled routes, and
// which public origin links in emails, notifications and connector URLs should point at.
import { isAdmin } from "./auth";
import { safeEqual } from "./token";

/** Production origin of the admin app. Override with ADMIN_ORIGIN (e.g. for a preview or another domain). */
export const DEFAULT_ADMIN_ORIGIN = "https://admin.aravindbaranitharan.in";

export function adminOrigin(): string {
  return (process.env.ADMIN_ORIGIN || DEFAULT_ADMIN_ORIGIN).replace(/\/+$/, "");
}

/**
 * True when the request carries `Authorization: Bearer ${CRON_SECRET}`, which is what Vercel's scheduler
 * sends to path targets (and what legacy Cron Jobs sent). Refuses everything when CRON_SECRET is unset.
 */
export async function isCronRequest(request: Request): Promise<boolean> {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return false;
  const header = request.headers.get("authorization") ?? "";
  if (!header.startsWith("Bearer ")) return false;
  return safeEqual(header.slice(7).trim(), secret);
}

/** Scheduled routes accept the scheduler's CRON_SECRET or a signed-in owner (the "run now" buttons). */
export async function isCronOrAdmin(request: Request): Promise<"cron" | "admin" | null> {
  if (await isCronRequest(request)) return "cron";
  if (await isAdmin()) return "admin";
  return null;
}

/**
 * Origin the browser used to reach us (for connector URLs shown in the UI). Uses the forwarded headers set by
 * Vercel and the dev server; falls back to the configured admin origin.
 */
export function requestOrigin(request: Request): string {
  const h = request.headers;
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!host) return adminOrigin();
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) || host.endsWith(".localhost") || host.includes(".localhost:");
  const proto = h.get("x-forwarded-proto")?.split(",")[0]?.trim() || (local ? "http" : "https");
  return `${proto}://${host}`;
}

/** Where the admin app's home lives relative to an origin: "/" on admin.<domain>, "/admin" elsewhere (dev, previews). */
export function adminHomePath(origin: string): string {
  try {
    return new URL(origin).hostname.startsWith("admin.") ? "/" : "/admin";
  } catch {
    return "/";
  }
}

export const apiTokenConfigured = () => (process.env.ADMIN_API_TOKEN?.length ?? 0) >= 24;
export const cronConfigured = () => (process.env.CRON_SECRET?.length ?? 0) >= 16;
