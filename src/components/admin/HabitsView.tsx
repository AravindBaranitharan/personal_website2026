"use client";

import { useState, type CSSProperties } from "react";
import { HABIT_COLORS, PARTS_OF_DAY, type AdminState, type Habit, type HabitColor, type PartOfDay } from "@/lib/admin/types";
import type { Mutate } from "./AdminApp";
import { api, type HabitDraft } from "./api";
import { Modal } from "./TaskEditor";
import { cadenceLabel, COLOR_VAR, DAY_LETTERS, DAY_NAMES, Dots, Empty, Streak } from "./ui";

const EMOJI = ["💧", "🏃", "🧘", "📚", "✍️", "🥗", "😴", "💊", "🧠", "🎯", "🌅", "🚿", "🦷", "🎸", "💻", "📵", "🙏", "🚶"];

export function HabitsView({ state, mutate }: { state: AdminState; mutate: Mutate }) {
  const [editing, setEditing] = useState<Habit | "new" | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const active = state.habits.filter((h) => !h.archived);
  const archived = state.habits.filter((h) => h.archived);

  return (
    <div>
      <header className="adm-section__head">
        <h1 className="adm-page-title">
          habits<em>.</em>
        </h1>
        <button className="adm-btn adm-btn--pink" onClick={() => setEditing("new")}>
          + new habit
        </button>
      </header>

      {active.length === 0 ? (
        <Empty title="Build the routine you want.">Start small: one habit you can do in two minutes, every day.</Empty>
      ) : (
        <ul className="adm-habit-list">
          {active.map((h) => (
            <HabitItem key={h.id} habit={h} onEdit={() => setEditing(h)} />
          ))}
        </ul>
      )}

      {archived.length ? (
        <div className="adm-section">
          <button className="adm-link" onClick={() => setShowArchived((v) => !v)} aria-expanded={showArchived}>
            {showArchived ? "hide" : "show"} archived ({archived.length})
          </button>
          {showArchived ? (
            <ul className="adm-habit-list adm-habit-list--archived">
              {archived.map((h) => (
                <HabitItem key={h.id} habit={h} onEdit={() => setEditing(h)} />
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {editing ? <HabitEditor habit={editing === "new" ? null : editing} mutate={mutate} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}

function HabitItem({ habit, onEdit }: { habit: Habit; onEdit: () => void }) {
  return (
    <li className="adm-habit-item" style={{ "--c": COLOR_VAR[habit.color] } as CSSProperties}>
      <button className="adm-habit-item__btn" onClick={onEdit} aria-label={`Edit ${habit.title}`}>
        <span className="adm-habit__emoji" aria-hidden="true">
          {habit.emoji ?? "○"}
        </span>
        <span className="adm-habit-item__main">
          <span className="adm-habit__title">{habit.title}</span>
          <span className="adm-habit__meta">
            <span>{cadenceLabel(habit.days)}</span>
            {habit.partOfDay !== "anytime" ? <span>{habit.partOfDay}</span> : null}
            {habit.remindAt ? <span>⏰ {habit.remindAt}</span> : null}
          </span>
        </span>
        <span className="adm-habit-item__stats">
          <Dots habit={habit} />
          <span className="adm-habit-item__nums">
            <Streak n={habit.streak} best={habit.bestStreak} />
            <span title="Best streak">best {habit.bestStreak}</span>
            <span title="Last 30 days">{Math.round(habit.rate30 * 100)}%</span>
          </span>
        </span>
      </button>
    </li>
  );
}

function HabitEditor({ habit, mutate, onClose }: { habit: Habit | null; mutate: Mutate; onClose: () => void }) {
  const [title, setTitle] = useState(habit?.title ?? "");
  const [notes, setNotes] = useState(habit?.notes ?? "");
  const [emoji, setEmoji] = useState(habit?.emoji ?? "");
  const [color, setColor] = useState<HabitColor>(habit?.color ?? "pink");
  const [days, setDays] = useState<number[]>(habit?.days ?? [0, 1, 2, 3, 4, 5, 6]);
  const [partOfDay, setPartOfDay] = useState<PartOfDay>(habit?.partOfDay ?? "anytime");
  const [remindAt, setRemindAt] = useState(habit?.remindAt ?? "");
  const [busy, setBusy] = useState(false);

  const toggleDay = (d: number) => setDays((ds) => (ds.includes(d) ? (ds.length > 1 ? ds.filter((x) => x !== d) : ds) : [...ds, d].sort()));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const draft: HabitDraft = { title: title.trim(), notes: notes.trim() || null, emoji: emoji.trim() || null, color, days, partOfDay, remindAt: remindAt || null };
    const ok = await mutate({
      run: () => (habit ? api.updateHabit(habit.id, draft) : api.createHabit(draft)),
      toast: { text: habit ? "Saved." : `New habit: ${draft.title}`, tone: habit ? undefined : "win" },
    });
    setBusy(false);
    if (ok) onClose();
  }

  async function archive() {
    if (!habit) return;
    const ok = await mutate({ run: () => api.updateHabit(habit.id, { archived: !habit.archived }), toast: { text: habit.archived ? "Restored." : "Archived. History kept." } });
    if (ok) onClose();
  }

  async function remove() {
    if (!habit || !confirm(`Delete “${habit.title}” and its whole history? Archive keeps the history.`)) return;
    const ok = await mutate({ run: () => api.deleteHabit(habit.id), toast: { text: "Deleted." } });
    if (ok) onClose();
  }

  return (
    <Modal title={habit ? "Edit habit" : "New habit"} onClose={onClose}>
      <form className="adm-form" onSubmit={save}>
        <div className="adm-row adm-row--emoji">
          <label className="adm-field adm-field--emoji">
            <span>Icon</span>
            <input className="adm-input adm-input--emoji" value={emoji} onChange={(e) => setEmoji([...e.target.value].slice(-2).join(""))} placeholder="○" />
          </label>
          <label className="adm-field">
            <span>Habit</span>
            <input className="adm-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Drink a glass of water" required maxLength={120} autoFocus />
          </label>
        </div>
        <div className="adm-emoji-row" role="group" aria-label="Pick an icon">
          {EMOJI.map((e) => (
            <button type="button" key={e} aria-pressed={emoji === e} onClick={() => setEmoji(e)}>
              {e}
            </button>
          ))}
        </div>
        <div className="adm-field">
          <span>Colour</span>
          <div className="adm-swatches" role="radiogroup" aria-label="Colour">
            {HABIT_COLORS.map((c) => (
              <button type="button" key={c} role="radio" aria-checked={color === c} aria-label={c} style={{ "--c": COLOR_VAR[c] } as CSSProperties} onClick={() => setColor(c)} />
            ))}
          </div>
        </div>
        <div className="adm-field">
          <span>Repeat on · {cadenceLabel(days)}</span>
          <div className="adm-days" role="group" aria-label="Days">
            {DAY_LETTERS.map((l, d) => (
              <button type="button" key={d} aria-pressed={days.includes(d)} aria-label={DAY_NAMES[d]} onClick={() => toggleDay(d)}>
                {l}
              </button>
            ))}
          </div>
          <div className="adm-presets">
            <button type="button" className="adm-link" onClick={() => setDays([0, 1, 2, 3, 4, 5, 6])}>
              every day
            </button>
            <button type="button" className="adm-link" onClick={() => setDays([1, 2, 3, 4, 5])}>
              weekdays
            </button>
            <button type="button" className="adm-link" onClick={() => setDays([0, 6])}>
              weekends
            </button>
          </div>
        </div>
        <div className="adm-row">
          <div className="adm-field">
            <span>Part of day</span>
            <div className="adm-seg" role="radiogroup" aria-label="Part of day">
              {PARTS_OF_DAY.map((p) => (
                <button type="button" key={p} role="radio" aria-checked={partOfDay === p} onClick={() => setPartOfDay(p)}>
                  {p}
                </button>
              ))}
            </div>
          </div>
        </div>
        <label className="adm-field">
          <span>Reminder (optional)</span>
          <input className="adm-input" type="time" value={remindAt} onChange={(e) => setRemindAt(e.target.value)} />
        </label>
        <label className="adm-field">
          <span>Why it matters (optional)</span>
          <textarea className="adm-input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} placeholder="So future you remembers." />
        </label>
        <footer className="adm-form__foot">
          {habit ? (
            <span className="adm-form__danger">
              <button type="button" className="adm-btn adm-btn--ghost" onClick={archive}>
                {habit.archived ? "restore" : "archive"}
              </button>
              <button type="button" className="adm-btn adm-btn--danger" onClick={remove}>
                delete
              </button>
            </span>
          ) : (
            <span />
          )}
          <button type="submit" className="adm-btn adm-btn--pink" disabled={busy || !title.trim()}>
            {busy ? "saving…" : habit ? "save" : "add habit"}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
