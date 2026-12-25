"use client";

import { useMemo, useState } from "react";
import type { AdminState } from "@/lib/admin/types";
import type { Mutate } from "./AdminApp";
import { api } from "./api";
import { parseQuickAdd } from "./parse";

/**
 * One line to capture anything. Tasks understand "today", "tomorrow", weekdays, "in 3 days",
 * "at 5pm", "!1" (priority) and "#tag". Start with "every " to make a daily habit instead.
 */
export function QuickAdd({ state, mutate }: { state: AdminState; mutate: Mutate }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  const isHabit = /^every\s/i.test(text.trim());
  const parsed = useMemo(() => (text.trim() && !isHabit ? parseQuickAdd(text, state.today, state.timezone) : null), [text, isHabit, state.today, state.timezone]);
  const habit = useMemo(() => (isHabit ? parseHabit(text) : null), [text, isHabit]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !text.trim()) return;
    setBusy(true);
    let ok: boolean;
    if (isHabit && habit?.title) {
      const draft = habit;
      ok = await mutate({ run: () => api.createHabit(draft), toast: { text: `New habit: ${draft.title}`, tone: "win" } });
    } else if (parsed?.title) {
      const { chips: _chips, ...draft } = parsed;
      void _chips;
      ok = await mutate({ run: () => api.createTask(draft), toast: { text: `Added: ${parsed.title}` } });
    } else {
      ok = false;
    }
    setBusy(false);
    if (ok) setText("");
  }

  return (
    <form className="adm-quick" onSubmit={submit}>
      <span className="adm-quick__plus" aria-hidden="true">
        +
      </span>
      <label htmlFor="adm-quick" className="sr-only">
        Add a task or habit
      </label>
      <input
        id="adm-quick"
        className="adm-quick__input"
        placeholder="Add a task… try “ship blog post fri at 6pm !1 #writing” or “every morning stretch”"
        value={text}
        onChange={(e) => setText(e.target.value)}
        autoComplete="off"
        enterKeyHint="done"
        maxLength={240}
      />
      {text.trim() ? (
        <div className="adm-quick__preview" aria-live="polite">
          <span className="adm-chip adm-chip--solid">{isHabit ? "habit" : "task"}</span>
          {habit ? (
            <>
              <span className="adm-chip">{habit.days.length === 7 ? "every day" : habit.days.length === 5 ? "weekdays" : "weekends"}</span>
              {habit.partOfDay !== "anytime" ? <span className="adm-chip">{habit.partOfDay}</span> : null}
              {habit.remindAt ? <span className="adm-chip">⏰ {habit.remindAt}</span> : null}
            </>
          ) : null}
          {parsed?.chips.map((c) => (
            <span key={c} className="adm-chip">
              {c}
            </span>
          ))}
        </div>
      ) : (
        <kbd className="adm-kbd" aria-hidden="true">
          N
        </kbd>
      )}
      <button className="adm-btn adm-btn--pink" type="submit" disabled={busy || !text.trim()}>
        {busy ? "…" : "Add"}
      </button>
    </form>
  );
}

/** "every weekday morning at 7am stretch" → { title: "Stretch", days: Mon–Fri, partOfDay: "morning", remindAt: "07:00" } */
function parseHabit(input: string) {
  let t = ` ${input.trim().replace(/^every\s+/i, "")} `;
  let days = [0, 1, 2, 3, 4, 5, 6];
  type Part = "morning" | "afternoon" | "evening" | "anytime";
  let partOfDay = "anytime" as Part;
  let remindAt: string | null = null;
  t = t.replace(/\s(weekdays?)(?=\s)/i, () => ((days = [1, 2, 3, 4, 5]), " "));
  t = t.replace(/\s(weekends?)(?=\s)/i, () => ((days = [0, 6]), " "));
  t = t.replace(/\s(day)(?=\s)/i, " ");
  t = t.replace(/\s(morning|afternoon|evening|night)(?=\s)/i, (_, p: string) => {
    partOfDay = p.toLowerCase() === "night" ? "evening" : (p.toLowerCase() as Part);
    return " ";
  });
  t = t.replace(/\s(?:at\s)?(\d{1,2})(?::(\d{2}))?\s?(am|pm)(?=\s)/i, (_, h: string, m: string | undefined, ap: string) => {
    const hour = (Number(h) % 12) + (ap.toLowerCase() === "pm" ? 12 : 0);
    remindAt = `${String(hour).padStart(2, "0")}:${m ?? "00"}`;
    return " ";
  });
  const title = t.replace(/\s+/g, " ").trim();
  return { title: title.charAt(0).toUpperCase() + title.slice(1), days, partOfDay, remindAt: remindAt as string | null };
}
