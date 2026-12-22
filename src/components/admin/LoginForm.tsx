"use client";

import { useState } from "react";

export function LoginForm() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!password || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      if (!res.ok) throw new Error(data.message ?? "Couldn't sign in.");
      // Full navigation so the proxy sees the new cookie.
      window.location.href = window.location.pathname.startsWith("/admin") ? "/admin" : "/";
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't sign in.");
      setBusy(false);
    }
  }

  return (
    <form className="adm-login__form" onSubmit={submit}>
      <label className="sr-only" htmlFor="adm-password">
        Password
      </label>
      <input
        id="adm-password"
        className="adm-input adm-input--lg"
        type="password"
        autoComplete="current-password"
        placeholder="password"
        autoFocus
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? "adm-login-error" : undefined}
      />
      <button className="adm-btn adm-btn--pink adm-btn--lg" type="submit" disabled={busy || !password}>
        {busy ? "checking…" : "let me in →"}
      </button>
      <p id="adm-login-error" className="adm-error" role="alert">
        {error}
      </p>
    </form>
  );
}
