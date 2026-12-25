// Interview prep (HQ): shared types and the day plan. No server imports, so the client can use it too.

/** The section's name, in the owner's words. "HQ" is only its name in the code. */
export const PREP_TITLE = ["Thothaalum parava illa,", "muyarchi panradha niruthidaadha.", "Unakkaana naal varum,", "annikku un kadhaiye vera!"];
import { addDays } from "./time";

export const PREP_LEVELS = ["basic", "core", "advanced", "expert"] as const;
export type PrepLevel = (typeof PREP_LEVELS)[number];
export const LEVEL_LABEL: Record<PrepLevel, string> = { basic: "Basics", core: "Core", advanced: "Advanced", expert: "Expert" };

export const NODE_KINDS = ["input", "process", "model", "store", "decision", "output"] as const;
export type FlowNode = { id: string; label: string; sub?: string; col: number; row: number; kind: (typeof NODE_KINDS)[number] };
export type FlowEdge = { from: string; to: string; label?: string };
export type Flow = { nodes: FlowNode[]; edges: FlowEdge[]; steps: { at: string[]; text: string }[] };

export type PrepBody = {
  hook: string;
  explain: string[];
  flow: Flow | null;
  code: { title: string; install: string[]; run: boolean; source: string; output: string; note: string } | null;
  params: { name: string; typical: string; effect: string }[];
  pitfalls: string[];
  questions: { q: string; a: string }[];
  sources: { title: string; url: string }[];
};

export type PrepLessonMeta = { id: number; level: PrepLevel; title: string; minutes: number; doneOn: string | null };
export type PrepLesson = PrepLessonMeta & { notes: string; body: PrepBody };
type TopicBase = { id: number; slug: string; title: string; tagline: string; emoji: string; color: string; why: string };
export type PrepTopicMeta = TopicBase & { lessons: PrepLessonMeta[] };
export type PrepTopic = TopicBase & { lessons: PrepLesson[] };

/** pace = lessons a day. A topic has four lessons, so 4 means a topic a day. */
export type PrepSettings = { pace: 1 | 2 | 4; interviewOn: string | null };
export type PrepState = { today: string; topics: PrepTopicMeta[]; settings: PrepSettings; dueCards: number; reviewedToday: number; streak: number };
export type PrepCard = { lessonId: number; question: number; q: string; a: string; topic: string; slug: string; level: PrepLevel; box: number };

export type PlanDay = { day: string; lessonIds: number[] };

/**
 * Today = what's already finished today plus the next unfinished lessons up to the pace; the rest follows in order.
 * Missing a day just moves the plan along, so there's never a pile of overdue lessons.
 */
export function buildPlan(topics: PrepTopicMeta[], { pace }: PrepSettings, today: string): PlanDay[] {
  const all = topics.flatMap((t) => t.lessons);
  const open = all.filter((l) => !l.doneOn).map((l) => l.id);
  const first = all.filter((l) => l.doneOn === today).map((l) => l.id);
  while (first.length < pace && open.length) first.push(open.shift()!);
  const days: PlanDay[] = first.length ? [{ day: today, lessonIds: first }] : [];
  for (let day = addDays(today, 1); open.length; day = addDays(day, 1)) days.push({ day, lessonIds: open.splice(0, pace) });
  return days;
}

export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
