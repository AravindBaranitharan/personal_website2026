"use client";

import type { AdminState, Habit, Task } from "@/lib/admin/types";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function call<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: init?.json !== undefined ? { "content-type": "application/json" } : undefined,
    body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body,
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as { success?: boolean; message?: string } & T;
  if (res.status === 401) {
    window.location.href = window.location.pathname.startsWith("/admin") ? "/admin/login" : "/login";
  }
  if (!res.ok || data.success === false) throw new ApiError(data.message ?? "Something went wrong.", res.status);
  return data;
}

type WithState = { state: AdminState };

export type HabitDraft = Partial<Pick<Habit, "title" | "notes" | "emoji" | "color" | "days" | "partOfDay" | "remindAt" | "archived" | "sort">>;
export type TaskDraft = Partial<Pick<Task, "title" | "notes" | "stage" | "priority" | "dueOn" | "remindAt" | "tags">>;

export const api = {
  state: () => call<WithState>("/api/admin/state").then((r) => r.state),
  history: (days = 30) =>
    call<{ history: HistoryItem[] }>(`/api/admin/history?days=${days}`).then((r) => r.history),
  logHabit: (id: number, status: "done" | "skipped" | null, day?: string) =>
    call<WithState>(`/api/admin/habits/${id}/log`, { method: "POST", json: { status, day } }).then((r) => r.state),
  createHabit: (draft: HabitDraft) => call<WithState>("/api/admin/habits", { method: "POST", json: draft }).then((r) => r.state),
  updateHabit: (id: number, draft: HabitDraft) =>
    call<WithState>(`/api/admin/habits/${id}`, { method: "PATCH", json: draft }).then((r) => r.state),
  deleteHabit: (id: number) => call<WithState>(`/api/admin/habits/${id}`, { method: "DELETE" }).then((r) => r.state),
  createTask: (draft: TaskDraft) => call<WithState>("/api/admin/tasks", { method: "POST", json: draft }).then((r) => r.state),
  updateTask: (id: number, draft: TaskDraft) =>
    call<WithState>(`/api/admin/tasks/${id}`, { method: "PATCH", json: draft }).then((r) => r.state),
  deleteTask: (id: number) => call<WithState>(`/api/admin/tasks/${id}`, { method: "DELETE" }).then((r) => r.state),
  logout: () => call<object>("/api/admin/logout", { method: "POST" }),
};

export type HistoryItem = {
  kind: "task" | "habit";
  id: number;
  title: string;
  emoji: string | null;
  color: string | null;
  at: string;
  /** The calendar day it counts for (a habit can be checked off for yesterday). */
  day: string;
  status: string;
};
