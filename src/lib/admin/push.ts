// Web push for the admin app: VAPID config, the subscription store, and fan-out with pruning of dead
// subscriptions. Server-only (web-push needs Node crypto).
import { sendNotification, WebPushError } from "web-push";
import type { Sql } from "./data";
import { adminOrigin } from "./integrations";

export type PushPayload = {
  title: string;
  body: string;
  /** Path or absolute URL opened when the notification is clicked. Defaults to the admin home. */
  url?: string;
  /** Notifications with the same tag replace each other on the device. */
  tag?: string;
  /** Keeps the notification on screen until acted on (where supported). */
  requireInteraction?: boolean;
};

export type PushResult = { sent: number; failed: number; pruned: number; subscriptions: number };

type VapidDetails = { subject: string; publicKey: string; privateKey: string };

export function vapidDetails(): VapidDetails | null {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return null;
  // Push services require a mailto: or https: contact. Fall back to the admin origin when VAPID_SUBJECT is unset.
  const raw = process.env.VAPID_SUBJECT?.trim();
  const subject = raw && /^(mailto:|https:)/.test(raw) ? raw : adminOrigin();
  return { subject, publicKey, privateKey };
}

export const pushConfigured = () => vapidDetails() !== null;

type SubRow = { id: string | number; endpoint: string; p256dh: string; auth: string };

export async function saveSubscription(sql: Sql, sub: { endpoint: string; keys: { p256dh: string; auth: string } }, userAgent: string | null) {
  await sql`
    insert into admin_push_subscriptions (endpoint, p256dh, auth, user_agent)
    values (${sub.endpoint}, ${sub.keys.p256dh}, ${sub.keys.auth}, ${userAgent?.slice(0, 300) ?? null})
    on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, user_agent = excluded.user_agent`;
}

export async function deleteSubscription(sql: Sql, endpoint: string) {
  const rows = await sql`delete from admin_push_subscriptions where endpoint = ${endpoint} returning id`;
  return rows.length > 0;
}

export async function countSubscriptions(sql: Sql): Promise<number> {
  const [row] = await sql`select count(*)::int as n from admin_push_subscriptions`;
  return Number(row?.n ?? 0);
}

export async function hasSubscription(sql: Sql, endpoint: string): Promise<boolean> {
  const rows = await sql`select 1 from admin_push_subscriptions where endpoint = ${endpoint}`;
  return rows.length > 0;
}

/**
 * Sends one notification to every stored subscription (or just `endpoint`). Subscriptions the push service
 * reports as gone (404/410) are deleted.
 */
export async function sendPush(sql: Sql, payload: PushPayload, { endpoint, ttlSeconds = 60 * 60 * 4 }: { endpoint?: string; ttlSeconds?: number } = {}): Promise<PushResult> {
  const vapid = vapidDetails();
  const rows = (endpoint
    ? await sql`select id, endpoint, p256dh, auth from admin_push_subscriptions where endpoint = ${endpoint}`
    : await sql`select id, endpoint, p256dh, auth from admin_push_subscriptions`) as SubRow[];
  const result: PushResult = { sent: 0, failed: 0, pruned: 0, subscriptions: rows.length };
  if (!vapid || rows.length === 0) return result;

  const body = JSON.stringify({ ...payload, url: payload.url ?? "/" });
  const dead: string[] = [];
  const delivered: string[] = [];

  await Promise.all(
    rows.map(async (r) => {
      try {
        await sendNotification({ endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } }, body, {
          vapidDetails: vapid,
          TTL: ttlSeconds,
          urgency: "high",
          timeout: 10_000,
        });
        result.sent++;
        delivered.push(r.endpoint);
      } catch (err) {
        const status = err instanceof WebPushError ? err.statusCode : 0;
        if (status === 404 || status === 410) {
          dead.push(r.endpoint);
          result.pruned++;
        } else {
          result.failed++;
          console.error("Push send failed:", status || (err instanceof Error ? err.message : err));
        }
      }
    }),
  );

  if (dead.length) await sql`delete from admin_push_subscriptions where endpoint = any(${dead}::text[])`;
  if (delivered.length) await sql`update admin_push_subscriptions set last_sent_at = now() where endpoint = any(${delivered}::text[])`;
  return result;
}
