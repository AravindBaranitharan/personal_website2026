"use client";

import type { AdminState, TeamData } from "@/lib/admin/types";
import type { Toast } from "./AdminApp";
import { EmailAccountCard } from "./EmailAccountCard";
import { IntegrationsPanel } from "./integrations/IntegrationsPanel";

const SHORTCUTS: [string, string][] = [
  ["N or /", "Quick add"],
  ["1 – 7", "Switch section"],
  ["Esc", "Close a dialog"],
];

const SYNTAX: [string, string][] = [
  ["today · tomorrow · fri · in 3 days", "due date"],
  ["at 5pm · at 17:30 · tonight", "reminder time"],
  ["!1 · !2 · !3", "priority (high, normal, low)"],
  ["#tag", "tag"],
  ["every [weekday|weekend] [morning|evening] … at 7am", "creates a habit"],
];

type Props = { state: AdminState; onLogout: () => void; team: TeamData | null; onTeam: (t: TeamData) => void; toast: (t: Omit<Toast, "id">) => void };

export function SettingsView({ state, onLogout, team, onTeam, toast }: Props) {
  return (
    <div className="adm-settings">
      <header className="adm-section__head">
        <h1 className="adm-page-title">Settings</h1>
      </header>

      <EmailAccountCard team={team} onTeam={onTeam} toast={toast} />

      <section className="adm-section adm-card" aria-labelledby="adm-int-title">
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
            Sign out
          </button>
        </section>
      </div>
    </div>
  );
}
