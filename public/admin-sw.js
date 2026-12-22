/* Service worker for the admin routine app (aravind. routine).
 * Registered by src/components/admin/integrations with scope "/" on admin.<domain> and "/admin/" elsewhere,
 * so it never controls the public site. It only handles push notifications: no fetch handler, no caching.
 */

const ICON = "/api/admin/icons/192";
const BADGE = "/api/admin/icons/badge";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "aravind. routine";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "",
      icon: ICON,
      badge: BADGE,
      tag: data.tag || undefined,
      renotify: Boolean(data.tag),
      requireInteraction: Boolean(data.requireInteraction),
      timestamp: Date.now(),
      data: { url: data.url || "/" },
    }),
  );
});

/** "/" means the admin home, which is the registration scope ("/" on the admin host, "/admin/" locally). */
function targetUrl(url) {
  const scope = self.registration.scope;
  if (!url || url === "/") return scope;
  return new URL(url.replace(/^\//, ""), scope).href;
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = targetUrl(event.notification.data && event.notification.data.url);
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of windows) {
        if (client.url.startsWith(self.registration.scope) && "focus" in client) {
          await client.focus();
          if ("navigate" in client && client.url !== target) {
            try {
              await client.navigate(target);
            } catch {
              /* cross-origin or not controlled: focusing is enough */
            }
          }
          return;
        }
      }
      await self.clients.openWindow(target);
    })(),
  );
});

/** Browsers can rotate a subscription; re-register the new one so reminders keep arriving. */
self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil(
    (async () => {
      const old = event.oldSubscription;
      const options = old && old.options ? old.options : null;
      const sub = event.newSubscription || (options ? await self.registration.pushManager.subscribe(options) : null);
      if (!sub) return;
      await fetch("/api/admin/push/subscribe", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sub.toJSON()),
      });
      if (old && old.endpoint !== sub.endpoint) {
        await fetch("/api/admin/push/unsubscribe", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: old.endpoint }),
        });
      }
    })(),
  );
});
