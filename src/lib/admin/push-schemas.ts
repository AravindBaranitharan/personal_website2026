import { z } from "zod";

const endpoint = z.url({ protocol: /^https$/, error: "The push endpoint must be an https URL." }).max(1000);

/** The JSON form of a browser PushSubscription (`subscription.toJSON()`). */
export const pushSubscriptionInput = z.object({
  endpoint,
  expirationTime: z.number().nullable().optional(),
  keys: z.object({
    p256dh: z.string().min(16).max(200),
    auth: z.string().min(8).max(100),
  }),
});

export const pushEndpointInput = z.object({ endpoint });

export const pushTestInput = z.object({
  endpoint: endpoint.optional(), // just this device; omit to ping every subscribed device
});
