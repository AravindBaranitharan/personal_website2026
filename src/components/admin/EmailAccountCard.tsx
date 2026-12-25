"use client";

import { useState } from "react";
import type { TeamData } from "@/lib/admin/types";
import type { Toast } from "./AdminApp";
import { api } from "./api";

/** Connect the account that team messages, reminders and the morning digest are sent from. */
export function EmailAccountCard({ team, onTeam, toast }: { team: TeamData | null; onTeam: (t: TeamData) => void; toast: (t: Omit<Toast, "id">) => void }) {
  const [editing, setEditing] = useState(false);
  const [other, setOther] = useState(false);
  const [address, setAddress] = useState("");
  const [password, setPassword] = useState("");
  const [fromName, setFromName] = useState("");
  const [host, setHost] = useState("");
  const [port, setPort] = useState<465 | 587>(587);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const email = team?.email;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onTeam(await api.saveEmailAccount({ address, password, fromName, ...(other ? { host, port } : {}) }));
      setPassword("");
      setEditing(false);
      toast({ text: "Email connected.", tone: "win" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't connect that account.");
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    if (!confirm("Disconnect this email account? Team messages, reminders and the digest will stop sending from it.")) return;
    try {
      onTeam(await api.deleteEmailAccount());
      toast({ text: "Email disconnected." });
    } catch (err) {
      toast({ text: err instanceof Error ? err.message : "Couldn't disconnect.", tone: "error" });
    }
  }

  if (!email) return null;
  return (
    <section className="adm-section adm-card" aria-labelledby="adm-email-h">
      <h2 id="adm-email-h">Email account</h2>
      {email.configured && !editing ? (
        <div className="adm-email-on">
          <p>
            Sending from <b>{email.fromName ? `${email.fromName} (${email.address})` : email.address}</b>
          </p>
          <div className="adm-form__danger">
            <button className="adm-btn" onClick={() => setEditing(true)}>
              Change
            </button>
            {email.source === "app" ? (
              <button className="adm-btn adm-btn--danger" onClick={disconnect}>
                Disconnect
              </button>
            ) : null}
          </div>
        </div>
      ) : (
        <form className="adm-form" onSubmit={save} autoComplete="off">
          <p className="adm-muted adm-form__hint">
            {other ? (
              "Use the outgoing (SMTP) details from your email provider."
            ) : (
              <>
                Gmail needs an app password, not your normal one.{" "}
                <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noreferrer">
                  Create one at Google
                </a>{" "}
                (2-Step Verification must be on), then paste the 16 letters here.
              </>
            )}
          </p>
          <div className="adm-seg" role="radiogroup" aria-label="Email provider">
            <button type="button" role="radio" aria-checked={!other} onClick={() => setOther(false)}>
              Gmail
            </button>
            <button type="button" role="radio" aria-checked={other} onClick={() => setOther(true)}>
              Other
            </button>
          </div>
          <div className="adm-row">
            <label className="adm-field">
              <span>Your email address</span>
              <input className="adm-input" type="email" value={address} onChange={(e) => setAddress(e.target.value)} required autoComplete="off" />
            </label>
            <label className="adm-field">
              <span>{other ? "Password" : "App password"}</span>
              <input className="adm-input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="new-password" />
            </label>
          </div>
          {other ? (
            <div className="adm-row">
              <label className="adm-field">
                <span>Server</span>
                <input className="adm-input" value={host} onChange={(e) => setHost(e.target.value)} required placeholder="smtp.example.com" />
              </label>
              <label className="adm-field">
                <span>Port</span>
                <select className="adm-input" value={port} onChange={(e) => setPort(Number(e.target.value) as 465 | 587)}>
                  <option value={587}>587 (STARTTLS)</option>
                  <option value={465}>465 (TLS)</option>
                </select>
              </label>
            </div>
          ) : null}
          <label className="adm-field">
            <span>Sender name (what your team sees)</span>
            <input className="adm-input" value={fromName} onChange={(e) => setFromName(e.target.value)} maxLength={80} placeholder="Aravind Baranitharan" />
          </label>
          {error ? (
            <p className="adm-error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="adm-form__foot">
            <span className="adm-muted adm-small">Stored encrypted. It’s never shown again.</span>
            <span className="adm-form__danger">
              {editing ? (
                <button type="button" className="adm-btn adm-btn--ghost" onClick={() => setEditing(false)}>
                  Cancel
                </button>
              ) : null}
              <button className="adm-btn adm-btn--pink" disabled={busy}>
                {busy ? "Checking…" : "Connect"}
              </button>
            </span>
          </div>
        </form>
      )}
    </section>
  );
}
