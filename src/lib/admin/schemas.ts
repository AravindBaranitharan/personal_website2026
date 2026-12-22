import { z } from "zod";
import { HABIT_COLORS, PARTS_OF_DAY, STAGES } from "./types";

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM");
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((s) => (s === "" ? null : s))
    .nullable();

export const habitInput = z.object({
  title: z.string().trim().min(1, "Give it a name").max(120),
  notes: optionalText(1000).optional(),
  emoji: optionalText(8).optional(),
  color: z.enum(HABIT_COLORS).optional(),
  days: z.array(z.number().int().min(0).max(6)).min(1, "Pick at least one day").max(7).optional(),
  partOfDay: z.enum(PARTS_OF_DAY).optional(),
  remindAt: time.nullable().optional(),
});

export const habitPatch = habitInput.partial().extend({
  archived: z.boolean().optional(),
  sort: z.number().int().optional(),
});

export const habitLogInput = z.object({
  day: day.optional(), // defaults to today
  status: z.enum(["done", "skipped"]).nullable(), // null clears the log
});

export const taskInput = z.object({
  title: z.string().trim().min(1, "Give it a name").max(200),
  notes: optionalText(4000).optional(),
  stage: z.enum(STAGES).optional(),
  priority: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
  dueOn: day.nullable().optional(),
  remindAt: z.iso.datetime({ offset: true }).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(24)).max(8).optional(),
});

export const taskPatch = taskInput.partial();

export const loginInput = z.object({ password: z.string().min(1).max(200) });
