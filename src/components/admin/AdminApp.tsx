"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { PREP_TITLE, type PrepState } from "@/lib/admin/prep-plan";
import type { AdminState, TeamData } from "@/lib/admin/types";
import { api, ApiError } from "./api";
import { HabitsView } from "./HabitsView";
import { HqView } from "./hq/HqView";
import { AdminReminderPing } from "./integrations/AdminReminderPing";
import { QuickAdd } from "./QuickAdd";
import { RecordView } from "./RecordView";
import { SettingsView } from "./SettingsView";
import { TasksView } from "./TasksView";
import { TeamView } from "./TeamView";
import { TodayView } from "./TodayView";

export type View = "today" | "tasks" | "habits" | "record" | "hq" | "team" | "settings";

const VIEWS: { id: View; label: string; short?: string; key: string; icon: string }[] = [
  { id: "today", label: "Today", key: "1", icon: "◐" },
  { id: "tasks", label: "Tasks", key: "2", icon: "▤" },
  { id: "habits", label: "Habits", key: "3", icon: "↻" },
  { id: "record", label: "Record", key: "4", icon: "▦" },
  { id: "hq", label: PREP_TITLE.join(" "), short: PREP_TITLE[0].replace(",", ""), key: "5", icon: "🔥" },
  { id: "team", label: "Team", key: "6", icon: "✉" },
  { id: "settings", label: "Settings", key: "7", icon: "⚙" },
];

// The current view lives in the URL hash, so the back button moves between sections.
function readHash(): View {
  const h = window.location.hash.slice(1).split("/")[0]; // HQ has pages of its own: #hq/<topic>
  return VIEWS.some((v) => v.id === h) ? (h as View) : "today";
}
function subscribeHash(cb: () => void) {
  window.addEventListener("popstate", cb);
  window.addEventListener("adm:view", cb);
  return () => {
    window.removeEventListener("popstate", cb);
    window.removeEventListener("adm:view", cb);
  };
}

export type Toast = { id: number; text: string; undo?: () => void; tone?: "error" | "win" };

/** Shared by every view: apply an optimistic change, run the request, then adopt the server's state. */
export type Mutate = (opts: {
  optimistic?: (s: AdminState) => AdminState;
  run: () => Promise<AdminState>;
  toast?: Omit<Toast, "id">;
}) => Promise<boolean>;

export function AdminApp() {
  const [state, setState] = useState<AdminState | null>(null);
  const [team, setTeam] = useState<TeamData | null>(null);
  const [prep, setPrep] = useState<PrepState | null>(null);
  const [prepLocked, setPrepLocked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const view = useSyncExternalStore(subscribeHash, readHash, () => "today" as View);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastId = useRef(0);
  const reminded = useRef(new Set<string>());

  const setView = useCallback((v: View) => {
    if (v === readHash() && !window.location.hash.includes("/")) return;
    history.pushState(null, "", v === "today" ? window.location.pathname : `#${v}`);
    window.dispatchEvent(new Event("adm:view"));
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, []);

  const pushToast = useCallback((t: Omit<Toast, "id">) => {
    const id = ++toastId.current;
    setToasts((ts) => [...ts.slice(-2), { ...t, id }]);
    setTimeout(() => setToasts((ts) => ts.filter((x) => x.id !== id)), t.undo ? 6000 : 3500);
  }, []);

  const refresh = useCallback(async () => {
    try {
      setState(await api.state());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't load your routine.");
    }
  }, []);

  const mutate: Mutate = useCallback(
    async ({ optimistic, run, toast }) => {
      if (optimistic) setState((s) => (s ? optimistic(s) : s));
      try {
        setState(await run());
        if (toast) pushToast(toast);
        return true;
      } catch (err) {
        pushToast({ text: err instanceof Error ? err.message : "That didn't save.", tone: "error" });
        void refresh();
        return false;
      }
    },
    [pushToast, refresh],
  );

  const loadTeam = useCallback(() => {
    api.team().then(setTeam, () => pushToast({ text: "Couldn't load your team.", tone: "error" }));
  }, [pushToast]);
  useEffect(loadTeam, [loadTeam]);

  const onPrep = useCallback((p: PrepState) => {
    setPrep(p);
    setPrepLocked(false);
  }, []);

  // Opening HQ or Today refetches it, so progress made through Claude or on another device shows up.
  useEffect(() => {
    if (view !== "hq" && view !== "today") return;
    api.prep().then(onPrep, (err) => {
      if (!(err instanceof ApiError && err.status === 423)) pushToast({ text: "Couldn't load your interview prep.", tone: "error" });
    });
  }, [view, onPrep, pushToast]);

  // Any prep request can find the section locked (the PIN lasts 12 hours).
  useEffect(() => {
    const onLocked = () => {
      setPrep(null);
      setPrepLocked(true);
    };
    window.addEventListener("adm:prep-locked", onLocked);
    return () => window.removeEventListener("adm:prep-locked", onLocked);
  }, []);

  // The team and email account changed: keep the "email connected" status in step too.
  const onTeam = useCallback(
    (t: TeamData) => {
      setTeam(t);
      void refresh();
    },
    [refresh],
  );

  // Initial load, refresh on focus and once a minute (catches the day rolling over).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loading data from the API on mount (state is set after the await)
    void refresh();
    const onFocus = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onFocus);
    const t = setInterval(refresh, 60_000);
    return () => {
      document.removeEventListener("visibilitychange", onFocus);
      clearInterval(t);
    };
  }, [refresh]);

  // Keyboard: 1–7 switch views, n or / focuses quick add.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest("input, textarea, select, [contenteditable]") || e.metaKey || e.ctrlKey || e.altKey) return;
      const v = VIEWS.find((x) => x.key === e.key);
      if (v) {
        e.preventDefault(); // or the digit lands in the PIN box that opens
        return setView(v.id);
      }
      if (e.key === "n" || e.key === "/") {
        e.preventDefault();
        document.getElementById("adm-quick")?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setView]);

  // In-app reminders while the tab is open (push and email cover the rest).
  useEffect(() => {
    if (!state) return;
    const now = new Date();
    const clock = new Intl.DateTimeFormat("en-GB", { timeZone: state.timezone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now);
    for (const h of state.habits) {
      const key = `h${h.id}:${state.today}`;
      if (h.archived || !h.dueToday || h.todayStatus || !h.remindAt || h.remindAt > clock || reminded.current.has(key)) continue;
      reminded.current.add(key);
      pushToast({ text: `${h.emoji ?? "⏰"} Time for: ${h.title}` });
    }
    for (const t of state.tasks) {
      const key = `t${t.id}`;
      if (t.stage === "done" || !t.remindAt || new Date(t.remindAt) > now || reminded.current.has(key)) continue;
      if (now.getTime() - new Date(t.remindAt).getTime() > 6 * 3600_000) continue;
      reminded.current.add(key);
      pushToast({ text: `⏰ ${t.title}` });
    }
  }, [state, pushToast]);

  const logout = async () => {
    await api.logout().catch(() => null);
    window.location.href = window.location.pathname.startsWith("/admin") ? "/admin/login" : "/login";
  };

  const dueCount = state ? state.totals.habitsDueToday - state.totals.habitsDoneToday : 0;
  const openCount = state?.totals.tasksOpen ?? 0;

  return (
    <div className="adm-app">
      <AdminReminderPing />
      <header className="adm-top">
        <button className="adm-mark adm-mark--btn" onClick={() => setView("today")} aria-label="Today">
          ai<span>.</span>
        </button>
        <nav className="adm-tabs" aria-label="Sections">
          {VIEWS.map((v) => (
            <button key={v.id} className="adm-tab" aria-label={v.short ? v.label : undefined} title={v.short ? v.label : undefined} aria-current={view === v.id ? "page" : undefined} onClick={() => setView(v.id)}>
              <span className="adm-tab__icon" aria-hidden="true">
                {v.icon}
              </span>
              {v.short ? (
                <>
                  <span className="adm-tab__label adm-tab__label--full">{v.label}</span>
                  <span className="adm-tab__label adm-tab__label--short" aria-hidden="true">
                    {v.short.split(" ")[0]}
                    <span> {v.short.split(" ").slice(1).join(" ")}</span>
                  </span>
                </>
              ) : (
                <span className="adm-tab__label">{v.label}</span>
              )}
              {v.id === "today" && dueCount > 0 ? <span className="adm-badge">{dueCount}</span> : null}
              {v.id === "tasks" && openCount > 0 ? <span className="adm-badge adm-badge--quiet">{openCount}</span> : null}
            </button>
          ))}
        </nav>
        <button className="adm-btn adm-btn--ghost adm-top__out" onClick={logout}>
          Sign out
        </button>
      </header>

      <main className="adm-main" id="main">
        {!state && !error ? <Skeleton /> : null}
        {error && !state ? (
          <div className="adm-empty">
            <p className="adm-empty__title">Couldn&apos;t load.</p>
            <p className="adm-muted">{error}</p>
            <button className="adm-btn" onClick={refresh}>
              Try again
            </button>
          </div>
        ) : null}
        {state ? (
          <>
            {view === "today" || view === "tasks" || view === "habits" ? <QuickAdd state={state} mutate={mutate} /> : null}
            <div className="adm-view" key={view}>
              {view === "today" && <TodayView state={state} mutate={mutate} setView={setView} team={team} prep={prep} prepLocked={prepLocked} />}
              {view === "tasks" && <TasksView state={state} mutate={mutate} />}
              {view === "habits" && <HabitsView state={state} mutate={mutate} />}
              {view === "record" && <RecordView state={state} />}
              {view === "hq" && <HqView prep={prep} locked={prepLocked} onPrep={onPrep} toast={pushToast} />}
              {view === "team" && <TeamView team={team} onTeam={onTeam} toast={pushToast} timezone={state.timezone} />}
              {view === "settings" && <SettingsView state={state} onLogout={logout} team={team} onTeam={onTeam} toast={pushToast} />}
            </div>
          </>
        ) : null}
      </main>

      <div className="adm-toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="adm-toast" data-tone={t.tone}>
            <span>{t.text}</span>
            {t.undo ? (
              <button
                className="adm-toast__undo"
                onClick={() => {
                  t.undo?.();
                  setToasts((ts) => ts.filter((x) => x.id !== t.id));
                }}
              >
                Undo
              </button>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}

function Skeleton() {
  return (
    <div className="adm-skeleton" aria-label="Loading">
      <i style={{ width: "60%", height: 72 }} />
      <i style={{ width: "100%", height: 56 }} />
      <i style={{ width: "100%", height: 120 }} />
      <i style={{ width: "100%", height: 120 }} />
    </div>
  );
}
