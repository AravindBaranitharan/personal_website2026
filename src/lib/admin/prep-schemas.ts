import { z } from "zod";
import { NODE_KINDS, PREP_LEVELS } from "./prep-plan";
import { addDays } from "./time";
import { HABIT_COLORS } from "./types";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2026-12-31").refine((d) => !Number.isNaN(Date.parse(`${d}T12:00:00Z`)) && addDays(d, 0) === d, "That date doesn't exist");

export const prepPinInput = z.object({ pin: z.string().regex(/^\d{6}$/, "The PIN is 6 digits.") });

export const prepSettingsInput = z.object({
  pace: z.union([z.literal(1), z.literal(2), z.literal(4)]).optional(),
  interviewOn: day.nullable().optional(),
});

export const prepLessonPatch = z.object({ done: z.boolean().optional(), notes: z.string().max(8000).optional() });

export const prepReviewInput = z.object({
  lessonId: z.number().int().positive(),
  question: z.number().int().min(0).max(50),
  rating: z.enum(["again", "hard", "good"]),
});

export const slugField = z.string().regex(/^[a-z0-9-]{1,60}$/, "Use lowercase letters, numbers and dashes");

export const prepTopicInput = z.object({
  slug: slugField,
  title: z.string().trim().min(1).max(60),
  tagline: z.string().trim().max(120).default(""),
  emoji: z.string().trim().min(1).max(8).default("📘"),
  color: z.enum(HABIT_COLORS).default("pink"),
  why: z.string().trim().max(600).default(""),
  position: z.number().int().min(0).max(10000).optional(),
});

const text = (max: number) => z.string().trim().min(1).max(max);
const flow = z
  .object({
    nodes: z
      .array(z.object({ id: text(24), label: text(24), sub: z.string().max(32).optional(), col: z.number().int().min(0).max(4), row: z.number().int().min(0).max(2), kind: z.enum(NODE_KINDS) }))
      .min(2)
      .max(12),
    edges: z.array(z.object({ from: text(24), to: text(24), label: z.string().max(20).optional() })).max(20),
    steps: z.array(z.object({ at: z.array(text(50)).max(12).describe('Node ids and "from>to" edges that light up'), text: text(300) })).min(1).max(10),
  })
  .superRefine((f, ctx) => {
    const ids = new Set(f.nodes.map((n) => n.id));
    const edges = new Set(f.edges.map((e) => `${e.from}>${e.to}`));
    if (ids.size !== f.nodes.length) ctx.addIssue({ code: "custom", message: "Flow node ids must be unique" });
    if (new Set(f.nodes.map((n) => `${n.col},${n.row}`)).size !== f.nodes.length) ctx.addIssue({ code: "custom", message: "Two flow nodes share a cell" });
    for (const e of f.edges) if (!ids.has(e.from) || !ids.has(e.to) || e.from === e.to) ctx.addIssue({ code: "custom", message: `Flow edge ${e.from}>${e.to} doesn't join two nodes` });
    for (const a of f.steps.flatMap((s) => s.at)) if (!ids.has(a) && !edges.has(a)) ctx.addIssue({ code: "custom", message: `Flow step mentions "${a}", which isn't a node or edge` });
  });

export const prepBodyInput = z.object({
  hook: text(400).describe("One-line analogy"),
  explain: z.array(text(1200)).min(1).max(10).describe("Paragraphs. Only **bold** and `code` markup."),
  flow: flow.nullable().default(null).describe("Animated flow chart on a grid: col 0-4, row 0-2"),
  code: z
    .object({ title: text(120), install: z.array(text(80)).max(12).default([]), run: z.boolean().default(false), source: text(12000), output: z.string().max(6000).default(""), note: z.string().max(600).default("") })
    .nullable()
    .default(null),
  params: z.array(z.object({ name: text(80), typical: z.string().max(160), effect: text(500) })).max(12).default([]),
  pitfalls: z.array(text(500)).max(8).default([]),
  questions: z.array(z.object({ q: text(400), a: text(2000) })).min(1).max(12),
  sources: z.array(z.object({ title: text(160), url: z.url({ protocol: /^https$/ }) })).max(8).default([]),
});

export const prepLessonInput = z.object({
  topic: slugField.describe("Topic slug"),
  level: z.enum(PREP_LEVELS),
  title: text(80),
  minutes: z.number().int().min(5).max(180).default(30),
  body: prepBodyInput,
});
