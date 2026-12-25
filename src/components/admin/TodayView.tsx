"use client";

import { useState, type CSSProperties } from "react";
import type { AdminState, Habit, PartOfDay, TeamData } from "@/lib/admin/types";
import type { Mutate, View } from "./AdminApp";
import type { PrepState } from "@/lib/admin/prep-plan";
import { api, type HabitDraft } from "./api";
import { PrepCard } from "./hq/HqView";
import { TaskRow } from "./TaskRow";
import { Avatar, Burst, COLOR_VAR, dayIn, Dots, Empty, Ring, Streak } from "./ui";

const PARTS: { id: PartOfDay; label: string; hint: string }[] = [
  { id: "morning", label: "Morning", hint: "before noon" },
  { id: "afternoon", label: "Afternoon", hint: "12 to 5" },
  { id: "evening", label: "Evening", hint: "after 5" },
  { id: "anytime", label: "Anytime", hint: "whenever" },
];

function greeting(timeZone: string) {
  const h = Number(new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", hourCycle: "h23" }).format(new Date()));
  if (h < 5) return "Still up";
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

function currentPart(timeZone: string): PartOfDay {
  const h = Number(new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", hourCycle: "h23" }).format(new Date()));
  return h < 12 ? "morning" : h < 17 ? "afternoon" : "evening";
}

export function setHabitStatus(s: AdminState, id: number, status: "done" | "skipped" | null): AdminState {
  const habits = s.habits.map((h) => {
    if (h.id !== id) return h;
    const was = h.todayStatus === "done";
    const now = status === "done";
    return {
      ...h,
      todayStatus: status,
      streak: h.streak + (now && !was ? 1 : !now && was ? -1 : 0),
      recent: h.recent.map((r) => (r.day === s.today ? { ...r, state: (status ?? "pending") as Habit["recent"][number]["state"] } : r)),
    };
  });
  const todays = habits.filter((h) => !h.archived && h.dueToday);
  return {
    ...s,
    habits,
    totals: {
      ...s.totals,
      habitsDueToday: todays.filter((h) => h.todayStatus !== "skipped").length,
      habitsDoneToday: todays.filter((h) => h.todayStatus === "done").length,
    },
  };
}

export function TodayView({ state, mutate, setView, team, prep, prepLocked }: { state: AdminState; mutate: Mutate; setView: (v: View) => void; team: TeamData | null; prep: PrepState | null; prepLocked: boolean }) {
  const todays = state.habits.filter((h) => !h.archived && h.dueToday);
  const pending = todays.filter((h) => !h.todayStatus);
  const finished = todays.filter((h) => h.todayStatus);
  const { habitsDoneToday: done, habitsDueToday: due } = state.totals;
  const progress = due ? done / due : 0;
  const perfect = due > 0 && done >= due;
  const now = currentPart(state.timezone);

  const open = state.tasks.filter((t) => t.stage !== "done");
  const onDeck = open.filter((t) => t.stage === "doing" || (t.dueOn && t.dueOn <= state.today));
  const upNext = open
    .filter((t) => !onDeck.includes(t))
    .sort((a, b) => a.priority - b.priority || (a.dueOn ?? "9").localeCompare(b.dueOn ?? "9"))
    .slice(0, Math.max(0, 5 - onDeck.length));
  const doneToday = state.tasks.filter((t) => t.stage === "done" && t.completedAt && dayIn(t.completedAt, state.timezone) === state.today);

  const log = (h: Habit, status: "done" | "skipped" | null) =>
    mutate({
      optimistic: (s) => setHabitStatus(s, h.id, status),
      run: () => api.logHabit(h.id, status),
      toast:
        status === "done"
          ? { text: `${h.emoji ?? "✓"} ${h.title}${h.streak + 1 > 1 ? `, ${h.streak + 1} in a row` : ""}`, tone: "win", undo: () => void log(h, null) }
          : status === "skipped"
            ? { text: `Skipped ${h.title} today. Streak kept.`, undo: () => void log(h, null) }
            : undefined,
    });

  const date = new Intl.DateTimeFormat("en-GB", { timeZone: state.timezone, weekday: "long", day: "numeric", month: "long" }).format(new Date());

  return (
    <div className="adm-today">
      <section className="adm-hero" data-perfect={perfect ? "" : undefined}>
        <div className="adm-hero__text">
          <p className="adm-eyebrow">{date}</p>
          <h1 className="adm-hero__title">
            {perfect ? (
              <>
                Perfect <em>day</em>
              </>
            ) : (
              <>
                {greeting(state.timezone)}, <em>Aravind</em>
              </>
            )}
          </h1>
          <p className="adm-hero__lead">
            {due === 0
              ? "Nothing scheduled today. Add a habit below, or enjoy the rest."
              : perfect
                ? "Everything's done. That's the whole trick: show up again tomorrow."
                : `${due - done} ${due - done === 1 ? "habit" : "habits"} to go${onDeck.length ? ` and ${onDeck.length} ${onDeck.length === 1 ? "task" : "tasks"} on deck` : ""}.`}
          </p>
          <div className="adm-pills">
            <span className="adm-pill">
              <b>{state.totals.currentPerfectStreak}</b> perfect {state.totals.currentPerfectStreak === 1 ? "day" : "days"} running
            </span>
            <button className="adm-pill adm-pill--btn" onClick={() => setView("tasks")}>
              <b>{state.totals.tasksOpen}</b> open tasks
            </button>
            <button className="adm-pill adm-pill--btn" onClick={() => setView("record")}>
              <b>{state.totals.tasksDoneThisWeek}</b> done this week
            </button>
          </div>
        </div>
        <Ring value={progress}>
          <span className="adm-ring__big">
            {done}
            <small>/{due}</small>
          </span>
          <span className="adm-ring__small">{perfect ? "all done" : "habits"}</span>
        </Ring>
        {perfect ? <div className="adm-confetti" aria-hidden="true">{Array.from({ length: 24 }, (_, i) => <i key={i} style={{ "--i": i } as CSSProperties} />)}</div> : null}
      </section>

      <PrepCard prep={prep} locked={prepLocked} />

      <section className="adm-section" aria-labelledby="adm-routine-h">
        <header className="adm-section__head">
          <h2 id="adm-routine-h">Routine</h2>
          <button className="adm-link" onClick={() => setView("habits")}>
            Manage habits →
          </button>
        </header>
        {todays.length === 0 ? (
          state.habits.some((h) => !h.archived) ? (
            <Empty title="Nothing scheduled today.">Enjoy the rest.</Empty>
          ) : (
            <StarterHabits mutate={mutate} />
          )
        ) : pending.length === 0 ? (
          <Empty title="All checked off. 🎉">Tap one below if you need to undo it.</Empty>
        ) : (
          PARTS.map((p) => {
            const items = pending.filter((h) => h.partOfDay === p.id);
            if (!items.length) return null;
            return (
              <div key={p.id} className="adm-part" data-now={p.id === now ? "" : undefined}>
                <h3 className="adm-part__title">
                  {p.label} <span>{p.id === now ? "now" : p.hint}</span>
                </h3>
                <ul className="adm-habits">
                  {items
                    .sort((a, b) => (a.remindAt ?? "99").localeCompare(b.remindAt ?? "99") || a.sort - b.sort)
                    .map((h) => (
                      <HabitCard key={h.id} habit={h} onDone={() => log(h, "done")} onSkip={() => log(h, "skipped")} />
                    ))}
                </ul>
              </div>
            );
          })
        )}
        {finished.length ? (
          <div className="adm-tray">
            <h3 className="adm-part__title">
              Done today <span>{finished.length}</span>
            </h3>
            <ul className="adm-tray__list">
              {finished.map((h) => (
                <li key={h.id}>
                  <button
                    className="adm-done-chip"
                    data-status={h.todayStatus}
                    style={{ "--c": COLOR_VAR[h.color] } as CSSProperties}
                    onClick={() => log(h, null)}
                    title="Undo"
                  >
                    <span aria-hidden="true">{h.todayStatus === "skipped" ? "↷" : (h.emoji ?? "✓")}</span>
                    {h.title}
                    {h.todayStatus === "done" && h.streak > 1 ? <small>🔥 {h.streak}</small> : null}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      <section className="adm-section" aria-labelledby="adm-deck-h">
        <header className="adm-section__head">
          <h2 id="adm-deck-h">On deck</h2>
          <button className="adm-link" onClick={() => setView("tasks")}>
            Open board →
          </button>
        </header>
        {onDeck.length + upNext.length === 0 ? (
          <Empty title="Inbox zero.">Nothing due. Add a task above when something comes up.</Empty>
        ) : (
          <>
            {onDeck.length ? (
              <ul className="adm-tasks">
                {onDeck.map((t) => (
                  <TaskRow key={t.id} task={t} state={state} mutate={mutate} />
                ))}
              </ul>
            ) : null}
            {upNext.length ? (
              <>
                <h3 className="adm-part__title">
                  Up next <span>no rush</span>
                </h3>
                <ul className="adm-tasks adm-tasks--quiet">
                  {upNext.map((t) => (
                    <TaskRow key={t.id} task={t} state={state} mutate={mutate} />
                  ))}
                </ul>
              </>
            ) : null}
          </>
        )}
        {doneToday.length ? (
          <p className="adm-muted adm-small adm-finished">
            ✓ Finished today: {doneToday.slice(0, 3).map((t) => t.title).join(", ")}
            {doneToday.length > 3 ? ` and ${doneToday.length - 3} more` : ""}
          </p>
        ) : null}
      </section>

      <TeamCard team={team} open={() => setView("team")} />
      <WeekCard state={state} open={() => setView("record")} />
    </div>
  );
}

const STARTERS: HabitDraft[] = [
  { title: "Drink a glass of water", emoji: "💧", color: "sky", partOfDay: "morning", remindAt: "07:00" },
  { title: "Plan the day", emoji: "🎯", color: "pink", partOfDay: "morning", remindAt: "09:00", days: [1, 2, 3, 4, 5] },
  { title: "Walk for 20 minutes", emoji: "🚶", color: "mint", partOfDay: "evening", remindAt: "18:30" },
  { title: "Read ten pages", emoji: "📚", color: "violet", partOfDay: "evening", remindAt: "21:30" },
  { title: "Sleep before midnight", emoji: "😴", color: "amber", partOfDay: "evening", remindAt: "23:00" },
];

/** One-tap habits for an empty routine. */
function StarterHabits({ mutate }: { mutate: Mutate }) {
  const [busy, setBusy] = useState(false);
  const add = async (h: HabitDraft) => {
    setBusy(true);
    await mutate({ run: () => api.createHabit(h), toast: { text: `New habit: ${h.title}`, tone: "win" } });
    setBusy(false);
  };
  return (
    <div className="adm-starters">
      <p className="adm-muted">Tap one to start your routine. You can change it any time.</p>
      <ul>
        {STARTERS.map((h) => (
          <li key={h.title}>
            <button disabled={busy} onClick={() => add(h)}>
              <span aria-hidden="true">{h.emoji}</span>
              <b>{h.title}</b>
              <small>
                {h.days ? "weekdays" : "every day"} at {h.remindAt}
              </small>
              <i aria-hidden="true">+</i>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function TeamCard({ team, open }: { team: TeamData | null; open: () => void }) {
  const last = team?.messages[0];
  return (
    <section className="adm-section adm-card" aria-labelledby="adm-team-h">
      <header className="adm-section__head">
        <h2 id="adm-team-h">Team</h2>
        <button className="adm-link" onClick={open}>
          Open team →
        </button>
      </header>
      {team && team.members.length ? (
        <>
          <div className="adm-avatars">
            {team.members.slice(0, 10).map((m) => (
              <span key={m.id} title={m.name}>
                <Avatar name={m.name} />
              </span>
            ))}
            {team.members.length > 10 ? <span className="adm-muted">+{team.members.length - 10}</span> : null}
          </div>
          <p className="adm-muted adm-small">{last ? `Last message: “${last.subject}”` : "You haven't sent a message yet."}</p>
        </>
      ) : (
        <p className="adm-muted">Add your team, then email one person or everyone from your own address.</p>
      )}
      <button className="adm-btn adm-btn--pink" onClick={open}>
        {team?.members.length ? "Write a message" : "Set up your team"}
      </button>
    </section>
  );
}

/** Tasks finished in the last 7 days, grouped by their first tag (GitHub imports are tagged with the project). */
function WeekCard({ state, open }: { state: AdminState; open: () => void }) {
  const counts = new Map<string, number>();
  for (const t of state.tasks) {
    if (t.stage !== "done") continue;
    const tag = t.tags.find((x) => x !== "github") ?? "other";
    counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  const rows = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 5);
  return (
    <section className="adm-section adm-card" aria-labelledby="adm-week-h">
      <header className="adm-section__head">
        <h2 id="adm-week-h">Finished in the last 7 days</h2>
        <button className="adm-link" onClick={open}>
          Open record →
        </button>
      </header>
      {rows.length ? (
        <ul className="adm-week">
          {rows.map(([tag, n]) => (
            <li key={tag}>
              <span>{tag}</span>
              <span className="adm-week__bar" aria-hidden="true">
                <i style={{ width: `${(n / rows[0][1]) * 100}%` }} />
              </span>
              <b>{n}</b>
            </li>
          ))}
        </ul>
      ) : (
        <p className="adm-muted">Finish a task and it shows up here.</p>
      )}
    </section>
  );
}

function HabitCard({ habit, onDone, onSkip }: { habit: Habit; onDone: () => void; onSkip: () => void }) {
  const [leaving, setLeaving] = useState(false);
  const color = COLOR_VAR[habit.color];
  const go = () => {
    if (leaving) return;
    setLeaving(true);
    setTimeout(onDone, 460);
  };
  return (
    <li className="adm-habit" data-leaving={leaving ? "" : undefined} style={{ "--c": color } as CSSProperties}>
      <button className="adm-habit__main" onClick={go} aria-label={`Check off ${habit.title}`}>
        <span className="adm-habit__fill" aria-hidden="true" />
        <span className="adm-habit__emoji" aria-hidden="true">
          {habit.emoji ?? "○"}
        </span>
        <span className="adm-habit__text">
          <span className="adm-habit__title">{habit.title}</span>
          <span className="adm-habit__meta">
            {habit.remindAt ? <span>⏰ {habit.remindAt}</span> : null}
            <Streak n={habit.streak} best={habit.bestStreak} />
            <Dots habit={habit} />
          </span>
        </span>
        <span className="adm-habit__tick" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M5 12.5l4.2 4.2L19 7" />
          </svg>
        </span>
        {leaving ? <Burst color={color} /> : null}
      </button>
      <button className="adm-habit__skip" onClick={onSkip} title="Skip today without breaking the streak">
        Skip
      </button>
    </li>
  );
}
