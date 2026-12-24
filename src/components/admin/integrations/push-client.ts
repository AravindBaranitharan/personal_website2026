// Browser-side helpers for the admin service worker and web push.

export const ADMIN_SW_URL = "/admin-sw.js";

/** The SW controls only the admin: "/" on admin.<domain>, "/admin" on localhost and preview hosts. */
export function adminSwScope(homePath: string): string {
  return homePath === "/" ? "/" : "/admin";
}

/** Same rule as the server's adminHomePath(), for code that runs before /api/admin/integrations answers. */
export function currentHomePath(): string {
  return typeof window !== "undefined" && window.location.hostname.startsWith("admin.") ? "/" : "/admin";
}

export function pushSupport(): { supported: true } | { supported: false; reason: string } {
  if (typeof window === "undefined") return { supported: false, reason: "Not in a browser." };
  if (!window.isSecureContext) return { supported: false, reason: "Push needs HTTPS (localhost is fine)." };
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent);
  const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    return {
      supported: false,
      reason: ios && !standalone ? "On iPhone and iPad, add this app to your Home Screen (Share → Add to Home Screen), open it from there, then turn notifications on." : "This browser doesn't support web push.",
    };
  }
  return { supported: true };
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** Registers (or updates) the admin service worker and resolves once it's active. */
export async function ensureServiceWorker(homePath: string): Promise<ServiceWorkerRegistration> {
  const reg = await navigator.serviceWorker.register(ADMIN_SW_URL, { scope: adminSwScope(homePath), updateViaCache: "none" });
  if (reg.active) return reg;
  const worker = reg.installing ?? reg.waiting;
  if (worker) {
    await new Promise<void>((resolve) => {
      if (worker.state === "activated") return resolve();
      const onChange = () => {
        if (worker.state === "activated") {
          worker.removeEventListener("statechange", onChange);
          resolve();
        }
      };
      worker.addEventListener("statechange", onChange);
    });
  }
  return reg;
}
