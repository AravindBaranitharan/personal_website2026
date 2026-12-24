"use client";

import { useMemo, useState } from "react";
import type { AdminState, Stage, Task } from "@/lib/admin/types";
import type { Mutate } from "./AdminApp";
import { TaskRow, useTaskActions } from "./TaskRow";
import { Empty } from "./ui";

const COLUMNS: { id: Stage; title: string; hint: string }[] = [
  { id: "todo", title: "To do", hint: "not started" },
  { id: "doing", title: "Doing", hint: "in motion" },
  { id: "done", title: "Done", hint: "last 7 days" },
];

/** Kanban board: drag a card between stages, or tap its stage pill to move it along. */
export function TasksView({ state, mutate }: { state: AdminState; mutate: Mutate }) {
  const [filter, setFilter] = useState<string | null>(null);
  const [over, setOver] = useState<Stage | null>(null);
  const { move } = useTaskActions(mutate);

  const tags = useMemo(() => [...new Set(state.tasks.flatMap((t) => t.tags))].sort(), [state.tasks]);
  const visible = filter ? state.tasks.filter((t) => t.tags.includes(filter)) : state.tasks;

  const sortCol = (stage: Stage, list: Task[]) =>
    stage === "done"
      ? list.sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? ""))
      : list.sort((a, b) => a.priority - b.priority || (a.dueOn ?? "9999").localeCompare(b.dueOn ?? "9999") || b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="adm-board-wrap">
      <header className="adm-section__head">
        <h1 className="adm-page-title">
          tasks<em>.</em>
        </h1>
        {tags.length ? (
          <div className="adm-filters" role="group" aria-label="Filter by tag">
            <button className="adm-chip adm-chip--btn" aria-pressed={!filter} onClick={() => setFilter(null)}>
              all
            </button>
            {tags.map((t) => (
              <button key={t} className="adm-chip adm-chip--btn" aria-pressed={filter === t} onClick={() => setFilter(filter === t ? null : t)}>
                #{t}
              </button>
            ))}
          </div>
        ) : null}
      </header>

      <div className="adm-board">
        {COLUMNS.map((col) => {
          const items = sortCol(col.id, visible.filter((t) => t.stage === col.id));
          return (
            <section
              key={col.id}
              className="adm-col"
              data-stage={col.id}
              data-over={over === col.id ? "" : undefined}
              aria-labelledby={`adm-col-${col.id}`}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(col.id);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                setOver(null);
                const id = Number(e.dataTransfer.getData("text/x-task"));
                const task = state.tasks.find((t) => t.id === id);
                if (task && task.stage !== col.id) void move(task, col.id);
              }}
            >
              <header className="adm-col__head">
                <h2 id={`adm-col-${col.id}`}>{col.title}</h2>
                <span className="adm-col__count">{items.length}</span>
                <span className="adm-col__hint">{col.hint}</span>
              </header>
              {items.length === 0 ? (
                <Empty title={col.id === "done" ? "Nothing finished yet." : col.id === "doing" ? "Nothing in motion." : "All clear."}>
                  {col.id === "doing" ? "Drag a card here when you start it." : null}
                </Empty>
              ) : (
                <ul className="adm-tasks">
                  {items.map((t) => (
                    <TaskRow
                      key={t.id}
                      task={t}
                      state={state}
                      mutate={mutate}
                      liProps={{
                        draggable: true,
                        onDragStart: (e) => {
                          e.dataTransfer.setData("text/x-task", String(t.id));
                          e.dataTransfer.effectAllowed = "move";
                        },
                      }}
                    />
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
