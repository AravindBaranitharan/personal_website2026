import { guard, jsonError, parseBody, serverError } from "@/lib/admin/http";
import { pushConfigured, sendPush } from "@/lib/admin/push";
import { pushTestInput } from "@/lib/admin/push-schemas";

/** Sends a test notification to this device (or every device when no endpoint is given). */
export async function POST(request: Request) {
  const g = await guard();
  if ("error" in g) return g.error;
  if (!pushConfigured()) return jsonError(503, "Push isn't configured: set NEXT_PUBLIC_VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY.");
  const body = await parseBody(request, pushTestInput);
  if ("error" in body) return body.error;
  try {
    const result = await sendPush(
      g.sql,
      { title: "aravind. routine", body: "Notifications are on. Reminders will land here.", tag: "test", url: "/" },
      { endpoint: body.data.endpoint, ttlSeconds: 300 },
    );
    if (result.subscriptions === 0) return jsonError(404, "No subscribed device found. Turn on notifications first.");
    return Response.json({ success: result.sent > 0, ...result });
  } catch (err) {
    return serverError("Push test failed", err);
  }
}
