"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import type { AdminState } from "@/lib/admin/types";
import { adminSwScope, ensureServiceWorker, pushSupport, urlBase64ToUint8Array } from "./push-client";
import "./integrations.css";

type IntegrationsInfo = {
  status: AdminState["integrations"] & { cron: boolean };
  timezone: string;
  origin: string;
  homePath: string;
  push: { publicKey: string | null; devices: number };
  schedules: { name: string; path: string; cron: string; timezone: string; label: string }[];
  calendar: { url: string; webcal: string; google: string } | null;
  mcp: { url: string; token: string | null; command: string | null };
};

type Note = { tone: "ok" | "error" | "info"; text: string } | null;

async function api<T = Record<string, unknown>>(path: string, init?: RequestInit): Promise<T & { success?: boolean; message?: string }> {
  const res = await fetch(path, {
    credentials: "same-origin",
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { message?: string }).message || `Request failed (${res.status})`);
  return data as T & { success?: boolean; message?: string };
}

const mask = (value: string, token: string | null) => (token ? value.split(token).join(`${token.slice(0, 4)}••••••••${token.slice(-4)}`) : value);

function Status({ on, onLabel = "on", offLabel = "not set up" }: { on: boolean; onLabel?: string; offLabel?: string }) {
  return <span className={`adm-int-pill ${on ? "adm-int-pill--on" : ""}`}>{on ? onLabel : offLabel}</span>;
}

function CopyField({ label, value, display, secret = false }: { label: string; value: string; display?: string; secret?: boolean }) {
  const [copied, setCopied] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const el = document.createElement("textarea");
      el.value = value;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      el.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };
  return (
    <div className="adm-int-field">
      <span className="adm-int-field__label">{label}</span>
      <div className="adm-int-field__row">
        <code className="adm-int-field__value">{secret && !revealed ? (display ?? value) : value}</code>
        {secret && (
          <button type="button" className="adm-int-icon-btn" onClick={() => setRevealed((r) => !r)} aria-label={revealed ? "Hide token" : "Show token"}>
            {revealed ? "hide" : "show"}
          </button>
        )}
        <button type="button" className={`adm-int-icon-btn ${copied ? "adm-int-icon-btn--done" : ""}`} onClick={copy}>
          {copied ? "copied" : "copy"}
        </button>
      </div>
    </div>
  );
}

function Card({ title, accent, status, children, wide = false }: { title: string; accent: "pink" | "lime" | "sky" | "violet"; status: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <article className={`adm-int-card ${wide ? "adm-int-card--wide" : ""}`}>
      <header className="adm-int-card__head">
        <span className={`adm-int-dot adm-int-dot--${accent}`} aria-hidden />
        <h3 className="adm-int-card__title">{title}</h3>
        {status}
      </header>
      {children}
    </article>
  );
}

function NoteLine({ note }: { note: Note }) {
  if (!note) return null;
  return (
    <p className={`adm-int-note adm-int-note--${note.tone}`} role={note.tone === "error" ? "alert" : "status"}>
      {note.text}
    </p>
  );
}

// ─── Push on this device ─────────────────────────────────────────────────────────────────────────

function PushCard({ info, configured }: { info: IntegrationsInfo | null; configured: boolean }) {
  const [support, setSupport] = useState<ReturnType<typeof pushSupport> | null>(null);
  const [subscription, setSubscription] = useState<PushSubscription | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<Note>(null);
  const [devices, setDevices] = useState<number | null>(null);
  const homePath = info?.homePath ?? "/";

  useEffect(() => {
    const s = pushSupport();
    let alive = true;
    (async () => {
      if (!s.supported) {
        if (alive) setSupport(s);
        return;
      }
      const reg = await navigator.serviceWorker.getRegistration(adminSwScope(homePath)).catch(() => undefined);
      const sub = (await reg?.pushManager.getSubscription().catch(() => null)) ?? null;
      if (alive) {
        setSupport(s);
        setSubscription(sub);
      }
    })();
    return () => {
      alive = false;
    };
  }, [homePath]);

  const shownDevices = devices ?? info?.push.devices ?? 0;

  const enable = async () => {
    if (!info?.push.publicKey) return;
    setBusy("enable");
    setNote(null);
    try {
      // Ask first, while we still hold the click's user activation (Safari requires it).
      const permission = await Notification.requestPermission();
      if (permission !== "granted") throw new Error(permission === "denied" ? "Notifications are blocked for this site. Allow them in the browser's site settings." : "Permission wasn't granted.");
      const reg = await ensureServiceWorker(homePath);
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(info.push.publicKey) }));
      const res = await api<{ devices: number }>("/api/admin/push/subscribe", { method: "POST", body: JSON.stringify(sub.toJSON()) });
      setSubscription(sub);
      setDevices(res.devices);
      await api("/api/admin/push/test", { method: "POST", body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => null);
      setNote({ tone: "ok", text: "Notifications are on for this device. A test is on its way." });
    } catch (err) {
      setNote({ tone: "error", text: err instanceof Error ? err.message : "Couldn't turn notifications on." });
    } finally {
      setBusy(null);
    }
  };

  const test = async () => {
    if (!subscription) return;
    setBusy("test");
    setNote(null);
    try {
      const res = await api<{ sent: number; pruned: number }>("/api/admin/push/test", { method: "POST", body: JSON.stringify({ endpoint: subscription.endpoint }) });
      setNote(res.sent ? { tone: "ok", text: "Sent. It should pop up in a second." } : { tone: "error", text: "The push service didn't accept it. Try turning notifications off and on." });
    } catch (err) {
      setNote({ tone: "error", text: err instanceof Error ? err.message : "Test failed." });
    } finally {
      setBusy(null);
    }
  };

  const disable = async () => {
    if (!subscription) return;
    setBusy("disable");
    setNote(null);
    try {
      const endpoint = subscription.endpoint;
      await subscription.unsubscribe().catch(() => false);
      const res = await api<{ devices: number }>("/api/admin/push/unsubscribe", { method: "POST", body: JSON.stringify({ endpoint }) });
      setSubscription(null);
      setDevices(res.devices);
      setNote({ tone: "info", text: "Notifications are off for this device." });
    } catch (err) {
      setNote({ tone: "error", text: err instanceof Error ? err.message : "Couldn't turn notifications off." });
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card title="Push reminders" accent="pink" status={<Status on={configured && Boolean(subscription)} onLabel="this device" offLabel={configured ? "off here" : "not set up"} />}>
      <p className="adm-int-copy">
        Habit and task reminders land as notifications. With no device subscribed they fall back to email.{" "}
        <span className="adm-int-muted">
          {shownDevices} device{shownDevices === 1 ? "" : "s"} subscribed.
        </span>
      </p>
      {!configured ? (
        <p className="adm-int-hint">
          Set <code>NEXT_PUBLIC_VAPID_PUBLIC_KEY</code>, <code>VAPID_PRIVATE_KEY</code> and <code>VAPID_SUBJECT</code> (generate with <code>npx web-push generate-vapid-keys</code>), then redeploy.
        </p>
      ) : support && !support.supported ? (
        <p className="adm-int-hint">{support.reason}</p>
      ) : (
        <div className="adm-int-actions">
          {subscription ? (
            <>
              <button type="button" className="adm-int-btn adm-int-btn--primary" onClick={test} disabled={busy !== null}>
                {busy === "test" ? "Sending…" : "Send a test"}
              </button>
              <button type="button" className="adm-int-btn" onClick={disable} disabled={busy !== null}>
                {busy === "disable" ? "Turning off…" : "Turn off here"}
              </button>
            </>
          ) : (
            <button type="button" className="adm-int-btn adm-int-btn--primary" onClick={enable} disabled={busy !== null || !support || !info?.push.publicKey}>
              {busy === "enable" ? "Turning on…" : "Turn on for this device"}
            </button>
          )}
        </div>
      )}
      <NoteLine note={note} />
    </Card>
  );
}

// ─── Digest + reminder runs ──────────────────────────────────────────────────────────────────────

function DigestCard({ info, emailOn }: { info: IntegrationsInfo | null; emailOn: boolean }) {
  const [busy, setBusy] = useState<"digest" | "remind" | null>(null);
  const [note, setNote] = useState<Note>(null);

  const sendDigest = async () => {
    setBusy("digest");
    setNote(null);
    try {
      const res = await api<{ subject: string }>("/api/admin/cron/digest", { method: "POST" });
      setNote({ tone: "ok", text: `Sent: “${res.subject}”` });
    } catch (err) {
      setNote({ tone: "error", text: err instanceof Error ? err.message : "Couldn't send the digest." });
    } finally {
      setBusy(null);
    }
  };

  const runReminders = async () => {
    setBusy("remind");
    setNote(null);
    try {
      const res = await api<{ habits: number; tasks: number; channel: string; note?: string }>("/api/admin/cron/remind", { method: "POST" });
      const n = res.habits + res.tasks;
      setNote({ tone: res.note && n === 0 ? "info" : "ok", text: res.note ?? (n ? `Sent ${n} reminder${n === 1 ? "" : "s"} by ${res.channel}.` : "Nothing due right now.") });
    } catch (err) {
      setNote({ tone: "error", text: err instanceof Error ? err.message : "Reminder check failed." });
    } finally {
      setBusy(null);
    }
  };

  const digest = info?.schedules.find((s) => s.name === "admin-digest");
  const remind = info?.schedules.find((s) => s.name === "admin-remind");

  return (
    <Card title="Morning digest" accent="lime" status={<Status on={emailOn} onLabel="email on" offLabel="no email" />}>
      <p className="adm-int-copy">
        Today&apos;s habits, open tasks, streaks and yesterday&apos;s score, in your inbox every morning.
      </p>
      <ul className="adm-int-schedule">
        {digest && (
          <li>
            <span>{digest.label}</span>
            <code>{digest.cron}</code>
          </li>
        )}
        {remind && (
          <li>
            <span>{remind.label}</span>
            <code>{remind.cron}</code>
          </li>
        )}
      </ul>
      {info && !info.status.cron && (
        <p className="adm-int-hint">
          <code>CRON_SECRET</code> isn&apos;t set, so the scheduled runs will be refused. Add it in Vercel (16+ random characters).
        </p>
      )}
      {!emailOn && (
        <p className="adm-int-hint">
          Connect your email account above to turn this on.
        </p>
      )}
      <div className="adm-int-actions">
        <button type="button" className="adm-int-btn adm-int-btn--primary" onClick={sendDigest} disabled={busy !== null || !emailOn}>
          {busy === "digest" ? "Sending…" : "Send digest now"}
        </button>
        <a className="adm-int-btn" href="/api/admin/cron/digest?preview=1" target="_blank" rel="noreferrer">
          Preview
        </a>
        <button type="button" className="adm-int-btn" onClick={runReminders} disabled={busy !== null}>
          {busy === "remind" ? "Checking…" : "Check reminders"}
        </button>
      </div>
      <NoteLine note={note} />
    </Card>
  );
}

// ─── Calendar feed ───────────────────────────────────────────────────────────────────────────────

function CalendarCard({ info, configured }: { info: IntegrationsInfo | null; configured: boolean }) {
  const cal = info?.calendar;
  const token = info?.mcp.token ?? null;
  return (
    <Card title="Calendar feed" accent="sky" status={<Status on={configured} onLabel="ready" />}>
      <p className="adm-int-copy">
        Habits as recurring events and dated tasks as all-day events, with alerts. Google refreshes subscribed calendars every few hours; Apple follows the hourly refresh hint.
      </p>
      {cal ? (
        <>
          <CopyField label="Subscription URL" value={cal.url} display={mask(cal.url, token)} secret />
          <div className="adm-int-actions">
            <a className="adm-int-btn adm-int-btn--primary" href={cal.google} target="_blank" rel="noreferrer">
              Add to Google Calendar
            </a>
            <a className="adm-int-btn" href={cal.webcal}>
              Open in Apple Calendar
            </a>
          </div>
          <p className="adm-int-hint">
            Google: Other calendars → <em>From URL</em>. Apple: File → <em>New Calendar Subscription</em>. The URL contains your API token; keep it private.
          </p>
        </>
      ) : (
        <p className="adm-int-hint">
          {info ? (
            <>
              Set <code>ADMIN_API_TOKEN</code> (24+ characters, <code>openssl rand -hex 24</code>) to enable the feed.
            </>
          ) : (
            "Loading…"
          )}
        </p>
      )}
    </Card>
  );
}

// ─── Claude (MCP) ────────────────────────────────────────────────────────────────────────────────

function ClaudeCard({ info, configured }: { info: IntegrationsInfo | null; configured: boolean }) {
  const mcp = info?.mcp;
  return (
    <Card title="Claude connector (MCP)" accent="violet" status={<Status on={configured} onLabel="ready" />}>
      <p className="adm-int-copy">
        Let Claude read today&apos;s routine, add and move tasks, log habits and pull stats. Tools: <code>get_today</code>, <code>add_task</code>, <code>update_task</code>,{" "}
        <code>complete_task</code>, <code>log_habit</code>, <code>add_habit</code>, <code>get_stats</code>, <code>delete_task</code>, <code>delete_habit</code>, <code>list_team</code>, <code>send_team_message</code>. Interview prep: <code>get_prep_plan</code>, <code>get_prep_lesson</code>, <code>update_prep_lesson</code>, <code>get_prep_questions</code>,{" "}
        <code>rate_prep_question</code>, <code>set_prep_plan</code>, <code>save_prep_topic</code>, <code>save_prep_lesson</code>.
      </p>
      {mcp?.token && mcp.command ? (
        <div className="adm-int-fields">
          <CopyField label="Endpoint (Streamable HTTP, bearer token)" value={mcp.url} />
          <CopyField label="Claude Code" value={mcp.command} display={mask(mcp.command, mcp.token)} secret />
        </div>
      ) : (
        <p className="adm-int-hint">
          {info ? (
            <>
              Set <code>ADMIN_API_TOKEN</code> (24+ characters) to enable the MCP endpoint.
            </>
          ) : (
            "Loading…"
          )}
        </p>
      )}
    </Card>
  );
}

/** Settings → Connections. Shows each integration's status and the controls to connect it. */
export function IntegrationsPanel({ integrations }: { integrations: AdminState["integrations"] }) {
  const [info, setInfo] = useState<IntegrationsInfo | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await api<IntegrationsInfo>("/api/admin/integrations");
      setInfo(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't load connection details.");
    }
  }, []);

  useEffect(() => {
    let alive = true;
    api<IntegrationsInfo>("/api/admin/integrations")
      .then((data) => alive && setInfo(data))
      .catch((err) => alive && setError(err instanceof Error ? err.message : "Couldn't load connection details."));
    return () => {
      alive = false;
    };
  }, []);

  const status = info?.status ?? integrations;

  return (
    <section className="adm-int" aria-labelledby="adm-int-title">
      <header className="adm-int-head">
        <div>
          <h2 id="adm-int-title" className="adm-int-title">
            Connections
          </h2>
          <p className="adm-int-sub">Reminders, the morning digest, your calendar and Claude.</p>
        </div>
        <ul className="adm-int-summary" aria-label="Integration status">
          {(["email", "push", "calendar", "mcp"] as const).map((k) => (
            <li key={k} className={status[k] ? "is-on" : ""}>
              {k === "mcp" ? "claude" : k}
            </li>
          ))}
        </ul>
      </header>
      {error && (
        <p className="adm-int-note adm-int-note--error" role="alert">
          {error}{" "}
          <button type="button" className="adm-int-link" onClick={load}>
            Retry
          </button>
        </p>
      )}
      <div className="adm-int-grid">
        <PushCard info={info} configured={status.push} />
        <DigestCard info={info} emailOn={status.email} />
        <CalendarCard info={info} configured={status.calendar} />
        <ClaudeCard info={info} configured={status.mcp} />
      </div>
    </section>
  );
}
