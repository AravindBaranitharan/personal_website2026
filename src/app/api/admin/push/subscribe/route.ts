import { guard, jsonError, parseBody, serverError } from "@/lib/admin/http";
import { countSubscriptions, pushConfigured, saveSubscription } from "@/lib/admin/push";
import { pushSubscriptionInput } from "@/lib/admin/push-schemas";

/** Stores this device's push subscription (idempotent per endpoint). */
export async function POST(request: Request) {
  const g = await guard();
  if ("error" in g) return g.error;
  if (!pushConfigured()) return jsonError(503, "Push isn't configured: set NEXT_PUBLIC_VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY.");
  const body = await parseBody(request, pushSubscriptionInput);
  if ("error" in body) return body.error;
  try {
    await saveSubscription(g.sql, body.data, request.headers.get("user-agent"));
    return Response.json({ success: true, devices: await countSubscriptions(g.sql) });
  } catch (err) {
    return serverError("Push subscribe failed", err);
  }
}
