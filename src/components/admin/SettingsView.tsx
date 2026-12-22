"use client";

import type { AdminState } from "@/lib/admin/types";
import { IntegrationsPanel } from "./integrations/IntegrationsPanel";

const SHORTCUTS: [string, string][] = [
  ["N or /", "Quick add"],
  ["1 – 5", "Switch section"],
  ["Esc", "Close a dialog"],
];

const SYNTAX: [string, string][] = [
  ["today · tomorrow · fri · in 3 days", "due date"],
  ["at 5pm · at 17:30 · tonight", "reminder time"],
  ["!1 · !2 · !3", "priority (high, normal, low)"],
  ["#tag", "tag"],
  ["every [weekday|weekend] [morning|evening] … at 7am", "creates a habit"],
];

export function SettingsView({ state, onLogout }: { state: AdminState; onLogout: () => void }) {
  return (
    <div className="adm-settings">
      <header className="adm-section__head">
        <h1 className="adm-page-title">
          settings<em>.</em>
        </h1>
      </header>

      <section className="adm-section adm-card" aria-labelledby="adm-int-h">
        <h2 id="adm-int-h">Reminders &amp; connectors</h2>
        <p className="adm-muted adm-small">Push notifications, the morning email, your calendar and Claude (MCP).</p>
        <IntegrationsPanel integrations={state.integrations} />
      </section>

      <div className="adm-split">
        <section className="adm-section adm-card" aria-labelledby="adm-syntax-h">
          <h2 id="adm-syntax-h">Quick add, decoded</h2>
          <dl className="adm-dl">
            {SYNTAX.map(([k, v]) => (
              <div key={k}>
                <dt>
                  <code>{k}</code>
                </dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="adm-section adm-card" aria-labelledby="adm-keys-h">
          <h2 id="adm-keys-h">Keyboard</h2>
          <dl className="adm-dl">
            {SHORTCUTS.map(([k, v]) => (
              <div key={k}>
                <dt>
                  <kbd className="adm-kbd">{k}</kbd>
                </dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <p className="adm-muted adm-small">
            Days roll over at midnight in <b>{state.timezone}</b>.
          </p>
          <button className="adm-btn adm-btn--ghost" onClick={onLogout}>
            sign out
          </button>
        </section>
      </div>
    </div>
  );
}
