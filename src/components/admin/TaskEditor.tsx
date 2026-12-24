"use client";

import { useEffect, useRef, useState } from "react";
import type { AdminState, Stage, Task } from "@/lib/admin/types";
import type { Mutate } from "./AdminApp";
import { api } from "./api";
import { zonedIso } from "./parse";

/** Wall-clock "YYYY-MM-DDTHH:MM" of an instant in a timezone, for <input type="datetime-local">. */
function localValue(iso: string | null, timeZone: string) {
  if (!iso) return "";
  const p = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? "";
  return `${g("year")}-${g("month")}-${g("day")}T${g("hour")}:${g("minute")}`;
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className="adm-modal"
      aria-label={title}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) ref.current?.close();
      }}
    >
      <div className="adm-modal__inner">
        <header className="adm-modal__head">
          <h2>{title}</h2>
          <button className="adm-icon-btn" onClick={() => ref.current?.close()} aria-label="Close">
            ×
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

export function TaskEditor({ task, state, mutate, onClose }: { task: Task; state: AdminState; mutate: Mutate; onClose: () => void }) {
  const [title, setTitle] = useState(task.title);
  const [notes, setNotes] = useState(task.notes ?? "");
  const [stage, setStage] = useState<Stage>(task.stage);
  const [priority, setPriority] = useState<1 | 2 | 3>(task.priority);
  const [dueOn, setDueOn] = useState(task.dueOn ?? "");
  const [remind, setRemind] = useState(localValue(task.remindAt, state.timezone));
  const [tags, setTags] = useState(task.tags.join(", "));
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const ok = await mutate({
      run: () =>
        api.updateTask(task.id, {
          title: title.trim(),
          notes: notes.trim() || null,
          stage,
          priority,
          dueOn: dueOn || null,
          remindAt: remind ? zonedIso(remind.slice(0, 10), remind.slice(11, 16), state.timezone) : null,
          tags: tags
            .split(",")
            .map((t) => t.trim().replace(/^#/, "").toLowerCase())
            .filter(Boolean)
            .slice(0, 8),
        }),
      toast: { text: "Saved." },
    });
    setBusy(false);
    if (ok) onClose();
  }

  async function remove() {
    if (!confirm(`Delete “${task.title}”? This can't be undone.`)) return;
    const ok = await mutate({
      optimistic: (s) => ({ ...s, tasks: s.tasks.filter((t) => t.id !== task.id) }),
      run: () => api.deleteTask(task.id),
      toast: { text: "Deleted." },
    });
    if (ok) onClose();
  }

  return (
    <Modal title="Edit task" onClose={onClose}>
      <form className="adm-form" onSubmit={save}>
        <label className="adm-field">
          <span>Title</span>
          <input className="adm-input" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} />
        </label>
        <label className="adm-field">
          <span>Notes</span>
          <textarea className="adm-input" rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={4000} />
        </label>
        <div className="adm-field">
          <span>Stage</span>
          <div className="adm-seg" role="radiogroup" aria-label="Stage">
            {(["todo", "doing", "done"] as Stage[]).map((s) => (
              <button type="button" key={s} role="radio" aria-checked={stage === s} onClick={() => setStage(s)}>
                {s === "todo" ? "to do" : s}
              </button>
            ))}
          </div>
        </div>
        <div className="adm-field">
          <span>Priority</span>
          <div className="adm-seg" role="radiogroup" aria-label="Priority">
            {([1, 2, 3] as const).map((p) => (
              <button type="button" key={p} role="radio" aria-checked={priority === p} onClick={() => setPriority(p)}>
                {p === 1 ? "high" : p === 2 ? "normal" : "low"}
              </button>
            ))}
          </div>
        </div>
        <div className="adm-row">
          <label className="adm-field">
            <span>Due</span>
            <input className="adm-input" type="date" value={dueOn} onChange={(e) => setDueOn(e.target.value)} />
          </label>
          <label className="adm-field">
            <span>Remind me</span>
            <input className="adm-input" type="datetime-local" value={remind} onChange={(e) => setRemind(e.target.value)} />
          </label>
        </div>
        <label className="adm-field">
          <span>Tags (comma separated)</span>
          <input className="adm-input" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="writing, money" />
        </label>
        <footer className="adm-form__foot">
          <button type="button" className="adm-btn adm-btn--danger" onClick={remove}>
            delete
          </button>
          <button type="submit" className="adm-btn adm-btn--pink" disabled={busy || !title.trim()}>
            {busy ? "saving…" : "save"}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
