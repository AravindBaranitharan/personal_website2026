"use client";

import { useEffect } from "react";
import { ADMIN_SW_URL, adminSwScope, currentHomePath } from "./push-client";

const KEY = "adm-remind-ping";
const EVERY_MS = 5 * 60_000;

/**
 * Mount once in the signed-in admin shell. On load (and when the tab comes back into view, at most every
 * 5 minutes) it asks the server to send any reminders that are due, so they go out promptly even between the
 * 15-minute scheduled runs. It also refreshes the service worker if notifications were already turned on.
 * Renders nothing.
 */
export function AdminReminderPing() {
  useEffect(() => {
    const ping = () => {
      if (document.visibilityState !== "visible") return;
      try {
        const last = Number(sessionStorage.getItem(KEY) ?? 0);
        if (Date.now() - last < EVERY_MS) return;
        sessionStorage.setItem(KEY, String(Date.now()));
      } catch {
        /* private mode: ping anyway */
      }
      fetch("/api/admin/cron/remind", { method: "POST", credentials: "same-origin", keepalive: true }).catch(() => {});
    };

    ping();
    document.addEventListener("visibilitychange", ping);

    if ("serviceWorker" in navigator && "Notification" in window && Notification.permission === "granted") {
      navigator.serviceWorker
        .getRegistration(adminSwScope(currentHomePath()))
        .then((reg) => (reg ? reg.update() : navigator.serviceWorker.register(ADMIN_SW_URL, { scope: adminSwScope(currentHomePath()), updateViaCache: "none" })))
        .catch(() => {});
    }

    return () => document.removeEventListener("visibilitychange", ping);
  }, []);

  return null;
}
