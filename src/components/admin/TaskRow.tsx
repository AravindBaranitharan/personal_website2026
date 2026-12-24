"use client";

import { useState } from "react";
import type { AdminState, Stage, Task } from "@/lib/admin/types";
import type { Mutate } from "./AdminApp";
import { api } from "./api";
import { TaskEditor } from "./TaskEditor";
import { Burst, formatDay, formatTime } from "./ui";

const NEXT: Record<Stage, Stage> = { todo: "doing", doing: "done", done: "todo" };
const STAGE_LABEL: Record<Stage, string> = { todo: "to do", doing: "doing", done: "done" };

/** Applies a task change locally so the UI moves before the server answers. */
export function patchTask(s: AdminState, id: number, patch: Partial<Task>): AdminState {
  const now = new Date().toISOString();
  return {
    ...s,
    tasks: s.tasks.map((t) =>
      t.id !== id
        ? t
        : {
            ...t,
            ...patch,
            completedAt: patch.stage === "done" ? now : patch.stage ? null : t.completedAt,
          },
    ),
  };
}

export function useTaskActions(mutate: Mutate) {
  const move = (task: Task, stage: Stage) =>
    mutate({
      optimistic: (s) => patchTask(s, task.id, { stage }),
      run: () => api.updateTask(task.id, { stage }),
      toast:
        stage === "done"
          ? { text: `Done: ${task.title}`, tone: "win", undo: () => void move(task, task.stage) }
          : undefined,
    });
  return { move };
}

export function TaskRow({
  task,
  state,
  mutate,
  showStage = true,
  liProps,
}: {
  task: Task;
  state: AdminState;
  mutate: Mutate;
  showStage?: boolean;
  liProps?: React.LiHTMLAttributes<HTMLLIElement> & { draggable?: boolean };
}) {
  const [leaving, setLeaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const { move } = useTaskActions(mutate);
  const done = task.stage === "done";
  const overdue = !done && task.dueOn && task.dueOn < state.today;

  const complete = () => {
    if (done) return void move(task, "todo");
    setLeaving(true);
    setTimeout(() => void move(task, "done"), 420);
  };

  return (
    <li {...liProps} className="adm-task" data-leaving={leaving ? "" : undefined} data-done={done ? "" : undefined} data-priority={task.priority}>
      <button className="adm-check" onClick={complete} aria-label={done ? `Mark “${task.title}” not done` : `Complete “${task.title}”`} aria-pressed={done}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 12.5l4.2 4.2L19 7" />
        </svg>
        {leaving ? <Burst color="var(--adm-lime)" /> : null}
      </button>
      <button className="adm-task__body" onClick={() => setEditing(true)}>
        <span className="adm-task__title">{task.title}</span>
        <span className="adm-task__meta">
          {task.priority === 1 ? <span className="adm-flag">high</span> : null}
          {task.dueOn ? (
            <span className="adm-due" data-overdue={overdue ? "" : undefined}>
              {formatDay(task.dueOn, state.today)}
            </span>
          ) : null}
          {task.remindAt ? <span className="adm-due">⏰ {formatTime(task.remindAt, state.timezone)}</span> : null}
          {task.tags.map((t) => (
            <span key={t} className="adm-tag">
              #{t}
            </span>
          ))}
          {task.notes ? <span className="adm-due" aria-label="has notes">✎</span> : null}
        </span>
      </button>
      {showStage && !done ? (
        <button className="adm-stage" data-stage={task.stage} onClick={() => void move(task, NEXT[task.stage])} title="Move to the next stage">
          {STAGE_LABEL[task.stage]}
          <span aria-hidden="true"> →</span>
        </button>
      ) : null}
      {editing ? <TaskEditor task={task} state={state} mutate={mutate} onClose={() => setEditing(false)} /> : null}
    </li>
  );
}
