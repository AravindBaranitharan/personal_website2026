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

export const loginInput = z.object({ pin: z.string().regex(/^\d{6}$/, "The PIN is 6 digits") });

const emailAddress = z.string().trim().max(254).pipe(z.email("That email address doesn't look right"));
const oneLine = (max: number) => z.string().trim().max(max).regex(/^[^\r\n]*$/, "Keep it on one line");

export const teamMemberInput = z.object({
  name: oneLine(80).min(1, "Give them a name"),
  email: emailAddress,
  role: oneLine(80).transform((s) => s || null).nullable().optional(),
});
export const teamMembersInput = z.object({ members: z.array(teamMemberInput).min(1, "Add at least one person").max(100) });

export const teamMessageInput = z.object({
  requestId: z.uuid(),
  to: z.union([z.literal("all"), z.array(z.number().int().positive()).min(1, "Pick at least one person").max(200)]),
  subject: oneLine(160).min(1, "Add a subject"),
  body: z.string().trim().min(1, "Write a message").max(8000),
  critical: z.boolean().default(false),
});

export const emailAccountInput = z.object({
  address: emailAddress,
  password: z.string().min(1, "Enter the app password").max(200),
  fromName: oneLine(80).transform((s) => s || null).nullable().optional(),
  host: z.string().trim().max(200).regex(/^([a-z0-9-]+\.)+[a-z]{2,}$/i, "Enter a server name like smtp.example.com").nullable().optional(),
  port: z.union([z.literal(465), z.literal(587)]).optional(),
});
