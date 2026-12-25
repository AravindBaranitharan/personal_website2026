"use client";

import type { PrepCard, PrepSettings, PrepState, PrepTopic } from "@/lib/admin/prep-plan";
import type { AdminState, Habit, Task, TeamData, TeamMessage } from "@/lib/admin/types";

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
  if (res.status === 423) window.dispatchEvent(new Event("adm:prep-locked"));
  if (!res.ok || data.success === false) throw new ApiError(data.message ?? "Something went wrong.", res.status);
  return data;
}

type WithState = { state: AdminState };

export type HabitDraft = Partial<Pick<Habit, "title" | "notes" | "emoji" | "color" | "days" | "partOfDay" | "remindAt" | "archived" | "sort">>;
export type TaskDraft = Partial<Pick<Task, "title" | "notes" | "stage" | "priority" | "dueOn" | "remindAt" | "tags">>;

type WithTeam = { team: TeamData };
export type MemberDraft = { name: string; email: string; role?: string | null };
export type MessageDraft = { requestId: string; to: "all" | number[]; subject: string; body: string; critical: boolean };
export type EmailAccountDraft = { address: string; password: string; fromName?: string | null; host?: string | null; port?: 465 | 587 };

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
  team: () => call<WithTeam>("/api/admin/team").then((r) => r.team),
  addMembers: (members: MemberDraft[]) => call<WithTeam>("/api/admin/team", { method: "POST", json: { members } }).then((r) => r.team),
  updateMember: (id: number, m: MemberDraft) => call<WithTeam>(`/api/admin/team/${id}`, { method: "PATCH", json: m }).then((r) => r.team),
  deleteMember: (id: number) => call<WithTeam>(`/api/admin/team/${id}`, { method: "DELETE" }).then((r) => r.team),
  sendMessage: (m: MessageDraft) => call<WithTeam & { message: TeamMessage }>("/api/admin/team/send", { method: "POST", json: m }),
  saveEmailAccount: (a: EmailAccountDraft) => call<WithTeam>("/api/admin/email-account", { method: "POST", json: a }).then((r) => r.team),
  deleteEmailAccount: () => call<WithTeam>("/api/admin/email-account", { method: "DELETE" }).then((r) => r.team),
  prep: () => call<{ prep: PrepState }>("/api/admin/prep").then((r) => r.prep),
  unlockPrep: (pin: string) => call<{ prep: PrepState }>("/api/admin/prep/lock", { method: "POST", json: { pin } }).then((r) => r.prep),
  lockPrep: () => call<object>("/api/admin/prep/lock", { method: "DELETE" }),
  savePrepPlan: (p: Partial<PrepSettings>) => call<{ prep: PrepState }>("/api/admin/prep", { method: "PATCH", json: p }).then((r) => r.prep),
  prepTopic: (slug: string) => call<{ topic: PrepTopic }>(`/api/admin/prep/topics/${encodeURIComponent(slug)}`).then((r) => r.topic),
  updatePrepLesson: (id: number, p: { done?: boolean; notes?: string }) =>
    call<{ prep: PrepState }>(`/api/admin/prep/lessons/${id}`, { method: "PATCH", json: p }).then((r) => r.prep),
  prepCards: (mode: "due" | "mock") => call<{ cards: PrepCard[] }>(`/api/admin/prep/cards?mode=${mode}`).then((r) => r.cards),
  ratePrepCard: (r: { lessonId: number; question: number; rating: "again" | "hard" | "good" }) =>
    call<{ prep: PrepState }>("/api/admin/prep/cards", { method: "POST", json: r }).then((x) => x.prep),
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
