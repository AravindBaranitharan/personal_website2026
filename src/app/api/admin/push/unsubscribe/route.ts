import { guard, parseBody, serverError } from "@/lib/admin/http";
import { countSubscriptions, deleteSubscription } from "@/lib/admin/push";
import { pushEndpointInput } from "@/lib/admin/push-schemas";

/** Forgets a device's push subscription. */
async function handle(request: Request) {
  const g = await guard();
  if ("error" in g) return g.error;
  const body = await parseBody(request, pushEndpointInput);
  if ("error" in body) return body.error;
  try {
    const removed = await deleteSubscription(g.sql, body.data.endpoint);
    return Response.json({ success: true, removed, devices: await countSubscriptions(g.sql) });
  } catch (err) {
    return serverError("Push unsubscribe failed", err);
  }
}

export const POST = handle;
export const DELETE = handle;
