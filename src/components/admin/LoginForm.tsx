"use client";

import { PinInput } from "./PinInput";

async function logIn(pin: string) {
  const res = await fetch("/api/admin/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ pin }),
  });
  const data = (await res.json().catch(() => ({}))) as { message?: string };
  if (!res.ok) throw new Error(data.message ?? "Couldn't sign in.");
  // Full navigation so the proxy sees the new cookie.
  window.location.href = window.location.pathname.startsWith("/admin") ? "/admin" : "/";
}

export function LoginForm() {
  return <PinInput id="adm-pin" label="Enter your PIN" busyText="Checking…" onSubmit={logIn} />;
}
