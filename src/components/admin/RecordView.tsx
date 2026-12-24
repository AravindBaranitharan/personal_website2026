"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import type { AdminState, HeatDay } from "@/lib/admin/types";
import { api, type HistoryItem } from "./api";
import { COLOR_VAR, Empty } from "./ui";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** 0–4 intensity: habit completion share, nudged up by finished tasks. */
function level(d: HeatDay) {
  const habit = d.habitsDue ? d.habitsDone / d.habitsDue : 0;
  const score = Math.min(1, habit + d.tasksDone * 0.15);
  if (score === 0) return 0;
  if (d.habitsDue && d.habitsDone >= d.habitsDue) return 4;
  return score < 0.34 ? 1 : score < 0.67 ? 2 : 3;
}

export function RecordView({ state }: { state: AdminState }) {
  const [history, setHistory] = useState<HistoryItem[] | null>(null);
  const [hover, setHover] = useState<HeatDay | null>(null);
  const [allLog, setAllLog] = useState(false);

  useEffect(() => {
    api.history(30).then(setHistory, () => setHistory([]));
  }, [state.now]);

  // Pad the front so columns start on Sunday.
  const cells = useMemo(() => {
    const first = new Date(`${state.heat[0].day}T12:00:00Z`).getUTCDay();
    return [...Array.from({ length: first }, () => null), ...state.heat];
  }, [state.heat]);
  const weeks = Math.ceil(cells.length / 7);

  const monthLabels = useMemo(() => {
    const out: { col: number; label: string }[] = [];
    let last = -1;
    cells.forEach((c, i) => {
      if (!c) return;
      const m = Number(c.day.slice(5, 7)) - 1;
      if (m !== last && c.day.slice(8) <= "07") {
        out.push({ col: Math.floor(i / 7), label: MONTHS[m] });
        last = m;
      }
    });
    return out;
  }, [cells]);

  const last30 = state.heat.slice(-30);
  const due30 = last30.reduce((a, d) => a + d.habitsDue, 0);
  const done30 = last30.reduce((a, d) => a + d.habitsDone, 0);
  const tasks30 = last30.reduce((a, d) => a + d.tasksDone, 0);
  const activeDays = state.heat.filter((d) => d.habitsDone + d.tasksDone > 0).length;

  // Last 12 weeks of habit completion.
  const weeksBars = useMemo(() => {
    const out: { label: string; rate: number; tasks: number }[] = [];
    for (let w = 11; w >= 0; w--) {
      const slice = state.heat.slice(state.heat.length - (w + 1) * 7, state.heat.length - w * 7);
      if (!slice.length) continue;
      const due = slice.reduce((a, d) => a + d.habitsDue, 0);
      const done = slice.reduce((a, d) => a + d.habitsDone, 0);
      out.push({ label: slice[0].day.slice(5).replace("-", "/"), rate: due ? done / due : 0, tasks: slice.reduce((a, d) => a + d.tasksDone, 0) });
    }
    return out;
  }, [state.heat]);

  const groups = useMemo(() => (history ? groupByDay(history) : []), [history]);
  const leaders = state.habits.filter((h) => !h.archived).sort((a, b) => b.streak - a.streak || b.rate30 - a.rate30);

  return (
    <div className="adm-record">
      <header className="adm-section__head">
        <h1 className="adm-page-title">
          record<em>.</em>
        </h1>
      </header>

      <div className="adm-tiles">
        <Tile big={`${due30 ? Math.round((done30 / due30) * 100) : 0}%`} label="habits kept, last 30 days" accent />
        <Tile big={state.totals.currentPerfectStreak} label="perfect days running" />
        <Tile big={state.totals.perfectDays} label="perfect days this year" />
        <Tile big={tasks30} label="tasks finished, last 30 days" />
        <Tile big={activeDays} label="active days this year" />
      </div>

      <section className="adm-section adm-heat-card" aria-labelledby="adm-heat-h">
        <header className="adm-section__head">
          <h2 id="adm-heat-h">The year so far</h2>
          <p className="adm-muted adm-small" aria-live="polite">
            {hover
              ? `${new Date(`${hover.day}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })} · ${hover.habitsDone}/${hover.habitsDue} habits · ${hover.tasksDone} tasks`
              : "Hover a day for details. Lime = perfect day."}
          </p>
        </header>
        <div className="adm-heat-scroll">
          <div className="adm-heat" style={{ "--weeks": weeks } as CSSProperties}>
            <div className="adm-heat__months" aria-hidden="true">
              {monthLabels.map((m) => (
                <span key={`${m.col}-${m.label}`} style={{ gridColumn: m.col + 1 }}>
                  {m.label}
                </span>
              ))}
            </div>
            <div className="adm-heat__grid" role="img" aria-label={`Activity heatmap: ${activeDays} active days in the last year`}>
              {cells.map((c, i) =>
                c ? (
                  <i
                    key={c.day}
                    data-level={level(c)}
                    data-today={c.day === state.today ? "" : undefined}
                    onMouseEnter={() => setHover(c)}
                    onMouseLeave={() => setHover(null)}
                  />
                ) : (
                  <i key={`pad-${i}`} data-pad="" />
                ),
              )}
            </div>
          </div>
        </div>
        <div className="adm-heat__legend" aria-hidden="true">
          less <i data-level="0" /> <i data-level="1" /> <i data-level="2" /> <i data-level="3" /> <i data-level="4" /> perfect
        </div>
      </section>

      <div className="adm-split">
        <section className="adm-section adm-card" aria-labelledby="adm-weeks-h">
          <h2 id="adm-weeks-h">Last 12 weeks</h2>
          <div className="adm-bars">
            {weeksBars.map((w) => (
              <div key={w.label} className="adm-bar" title={`Week of ${w.label}: ${Math.round(w.rate * 100)}% of habits, ${w.tasks} tasks`}>
                <span className="adm-bar__fill" style={{ height: `${Math.max(4, w.rate * 100)}%` }} data-full={w.rate >= 1 ? "" : undefined} />
                <span className="adm-bar__label">{w.label}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="adm-section adm-card" aria-labelledby="adm-leaders-h">
          <h2 id="adm-leaders-h">Streaks</h2>
          {leaders.length === 0 ? (
            <Empty title="No habits yet." />
          ) : (
            <ol className="adm-leaders">
              {leaders.map((h) => (
                <li key={h.id} style={{ "--c": COLOR_VAR[h.color] } as CSSProperties}>
                  <span className="adm-leaders__name">
                    {h.emoji ?? "○"} {h.title}
                  </span>
                  <span className="adm-leaders__bar">
                    <i style={{ width: `${Math.round(h.rate30 * 100)}%` }} />
                  </span>
                  <span className="adm-leaders__num">
                    🔥 {h.streak} <small>best {h.bestStreak}</small>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      <section className="adm-section adm-card" aria-labelledby="adm-log-h">
        <h2 id="adm-log-h">Log · last 30 days</h2>
        {!history ? (
          <p className="adm-muted">Loading…</p>
        ) : history.length === 0 ? (
          <Empty title="Nothing logged yet.">Check off a habit or finish a task and it shows up here.</Empty>
        ) : (
          <ol className="adm-log">
            {groups
              .slice(0, allLog ? undefined : 5)
              .map(([day, items]) => (
              <li key={day}>
                <h3>{day}</h3>
                <ul>
                  {items.map((it) => (
                    <li key={`${it.kind}-${it.id}-${it.day}`} data-kind={it.kind} data-status={it.status}>
                      <span className="adm-log__dot" style={{ background: it.color ? COLOR_VAR[it.color as keyof typeof COLOR_VAR] : "var(--adm-lime)" }} />
                      <span className="adm-log__what">
                        {it.kind === "habit" ? (it.emoji ?? "↻") : "✓"} {it.title}
                        {it.status === "skipped" ? <small> skipped</small> : null}
                      </span>
                      <time className="adm-log__time">
                        {new Intl.DateTimeFormat("en-GB", { timeZone: state.timezone, hour: "2-digit", minute: "2-digit" }).format(new Date(it.at))}
                      </time>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        )}
        {groups.length > 5 ? (
          <button className="adm-btn adm-btn--ghost adm-log__more" onClick={() => setAllLog((v) => !v)}>
            {allLog ? "show less" : `show all ${groups.length} days`}
          </button>
        ) : null}
      </section>
    </div>
  );
}

function Tile({ big, label, accent }: { big: string | number; label: string; accent?: boolean }) {
  return (
    <div className="adm-tile" data-accent={accent ? "" : undefined}>
      <span className="adm-tile__big">{big}</span>
      <span className="adm-tile__label">{label}</span>
    </div>
  );
}

function groupByDay(items: HistoryItem[]): [string, HistoryItem[]][] {
  const fmt = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "long", day: "numeric", month: "short" });
  const map = new Map<string, HistoryItem[]>();
  for (const it of items) {
    const k = fmt.format(new Date(`${it.day}T12:00:00Z`));
    if (!map.has(k)) map.set(k, []);
    map.get(k)!.push(it);
  }
  return [...map.entries()];
}
