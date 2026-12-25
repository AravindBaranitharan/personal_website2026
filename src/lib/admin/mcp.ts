// MCP tools so Claude (Claude Code, Claude Desktop, claude.ai connectors) can read and manage the routine.
// Mounted by src/app/api/admin/mcp/route.ts behind the ADMIN_API_TOKEN check.
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { getSql } from "@/lib/db";
import { createHabit, createTask, deleteHabit, deleteTask, loadState, logHabit, updateTask } from "./data";
import { emailStatus } from "./email-account";
import { registerPrepTools } from "./prep-mcp";
import { PREP_TITLE } from "./prep-plan";
import { habitInput, taskInput, taskPatch, teamMessageInput } from "./schemas";
import { listMembers, sendTeamMessage } from "./team";
import { addDays, clockKey, dayKey } from "./time";
import { HABIT_COLORS, PARTS_OF_DAY, STAGES, type AdminState, type Task } from "./types";

export const MCP_INSTRUCTIONS = `Aravind's personal routine tracker: recurring habits (scheduled on weekdays, checked off daily) and one-off tasks that move todo → doing → done.
Start with get_today to see what's due and to learn habit/task ids. Use get_stats for streaks and history (it also lists every habit, including ones not due today).
Days are YYYY-MM-DD in the owner's timezone (see "timezone" in get_today). Task remindAt is an ISO 8601 datetime with an offset; habit remindAt is local HH:MM.
To email the team: list_team for ids, then send_team_message without confirm to get a preview. Show the owner that preview and only call it again with confirm: true and the same requestId once they agree.
Interview prep (the owner's section is called "${PREP_TITLE.join(" ")}"): get_prep_plan for today's lessons, get_prep_lesson to teach one, get_prep_questions to quiz the owner and rate_prep_question to save how each answer went.`;

type ToolResult = { content: { type: "text"; text: string }[]; isError?: boolean };

const ok = (data: unknown): ToolResult => ({ content: [{ type: "text", text: JSON.stringify(data, null, 2) }] });
const fail = (message: string): ToolResult => ({ content: [{ type: "text", text: message }], isError: true });

function db() {
  const sql = getSql();
  if (!sql) throw new Error("DATABASE_URL isn't set on the server.");
  return sql;
}

/** Runs a tool body, turning thrown errors into MCP tool errors instead of protocol errors. */
async function run(fn: () => Promise<ToolResult>): Promise<ToolResult> {
  try {
    return await fn();
  } catch (err) {
    console.error("MCP tool failed:", err instanceof Error ? err.message : err);
    return fail(err instanceof Error ? err.message : "Something went wrong on the server.");
  }
}

const zodMessage = (e: z.ZodError) => e.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; ");

const slimTask = (t: Task) => ({
  id: t.id,
  title: t.title,
  stage: t.stage,
  priority: t.priority,
  dueOn: t.dueOn,
  remindAt: t.remindAt,
  tags: t.tags,
  ...(t.notes ? { notes: t.notes } : {}),
  ...(t.completedAt ? { completedAt: t.completedAt } : {}),
});

function todaySummary(state: AdminState) {
  const { today } = state;
  const open = state.tasks.filter((t) => t.stage !== "done");
  const overdue = open.filter((t) => t.dueOn && t.dueOn < today);
  const dueToday = open.filter((t) => t.dueOn === today);
  const doing = open.filter((t) => t.stage === "doing" && !(t.dueOn && t.dueOn <= today));
  const rest = open.filter((t) => !overdue.includes(t) && !dueToday.includes(t) && !doing.includes(t));
  return {
    today,
    timezone: state.timezone,
    localTime: clockKey(new Date(state.now)),
    habits: state.habits
      .filter((h) => !h.archived && h.dueToday)
      .map((h) => ({
        id: h.id,
        title: h.title,
        emoji: h.emoji,
        partOfDay: h.partOfDay,
        remindAt: h.remindAt,
        status: h.todayStatus ?? "pending",
        streak: h.streak,
      })),
    tasks: {
      overdue: overdue.map(slimTask),
      dueToday: dueToday.map(slimTask),
      doing: doing.map(slimTask),
      todo: rest.slice(0, 40).map(slimTask),
      ...(rest.length > 40 ? { todoNotShown: rest.length - 40 } : {}),
      doneLast7Days: state.tasks.filter((t) => t.stage === "done").length,
    },
    totals: state.totals,
  };
}

// MCP-facing input schemas: plain JSON-Schema-friendly shapes (no transforms). Values are re-validated with the
// app's own zod schemas (src/lib/admin/schemas.ts) before they reach the database.
const dayField = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe("Calendar day, YYYY-MM-DD");
const taskFields = {
  notes: z.string().max(4000).nullable().optional().describe("Free-form notes; null clears"),
  stage: z.enum(STAGES).optional().describe("todo | doing | done"),
  priority: z.number().int().min(1).max(3).optional().describe("1 = high, 2 = normal, 3 = low"),
  dueOn: dayField.nullable().optional().describe("Due date YYYY-MM-DD; null clears"),
  remindAt: z.string().nullable().optional().describe("Reminder moment, ISO 8601 with offset (e.g. 2026-12-24T09:00:00+05:30); null clears"),
  tags: z.array(z.string().min(1).max(24)).max(8).optional().describe("Up to 8 short tags"),
};

export function registerRoutineTools(server: McpServer) {
  registerPrepTools(server, { run, ok, fail });

  server.registerTool(
    "get_today",
    {
      title: "Today's routine",
      description: "Habits due today with their status (done / skipped / pending) and streaks, open tasks grouped as overdue / due today / doing / todo, and today's totals.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    () => run(async () => ok(todaySummary(await loadState(db())))),
  );

  server.registerTool(
    "add_task",
    {
      title: "Add a task",
      description: "Create a one-off task. Defaults: stage todo, priority 2, no due date.",
      inputSchema: z.object({ title: z.string().min(1).max(200).describe("What needs doing"), ...taskFields }),
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    },
    (args) =>
      run(async () => {
        const parsed = taskInput.safeParse(args);
        if (!parsed.success) return fail(zodMessage(parsed.error));
        return ok({ created: slimTask(await createTask(db(), parsed.data)) });
      }),
  );

  server.registerTool(
    "update_task",
    {
      title: "Update a task",
      description: "Change any field of a task, including moving it between stages (todo / doing / done). Only the fields you pass change. Changing remindAt re-arms its reminder.",
      inputSchema: z.object({ id: z.number().int().positive().describe("Task id from get_today"), title: z.string().min(1).max(200).optional(), ...taskFields }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    ({ id, ...rest }) =>
      run(async () => {
        const patch = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined));
        if (!Object.keys(patch).length) return fail("Pass at least one field to change.");
        const parsed = taskPatch.safeParse(patch);
        if (!parsed.success) return fail(zodMessage(parsed.error));
        const task = await updateTask(db(), id, parsed.data);
        return task ? ok({ updated: slimTask(task) }) : fail(`No task with id ${id}.`);
      }),
  );

  server.registerTool(
    "complete_task",
    {
      title: "Complete a task",
      description: "Mark a task done (stamps its completion time).",
      inputSchema: z.object({ id: z.number().int().positive().describe("Task id from get_today") }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    ({ id }) =>
      run(async () => {
        const task = await updateTask(db(), id, { stage: "done" });
        return task ? ok({ completed: slimTask(task) }) : fail(`No task with id ${id}.`);
      }),
  );

  server.registerTool(
    "log_habit",
    {
      title: "Log a habit",
      description: "Check a habit off for a day (done), skip it deliberately (skipped, doesn't break the streak), or clear the mark. Day defaults to today; up to 60 days back.",
      inputSchema: z.object({
        id: z.number().int().positive().describe("Habit id from get_today or get_stats"),
        status: z.enum(["done", "skipped", "clear"]),
        day: dayField.optional().describe("Defaults to today"),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    ({ id, status, day }) =>
      run(async () => {
        const today = dayKey();
        const d = day ?? today;
        if (d > today) return fail("You can't log the future.");
        if (d < addDays(today, -60)) return fail("That's more than 60 days back.");
        const sql = db();
        if (!(await logHabit(sql, id, d, status === "clear" ? null : status))) return fail(`No habit with id ${id}.`);
        const habit = (await loadState(sql)).habits.find((h) => h.id === id);
        return ok({ habit: habit ? { id: habit.id, title: habit.title, day: d, status: status === "clear" ? null : status, streak: habit.streak, bestStreak: habit.bestStreak } : { id, day: d } });
      }),
  );

  server.registerTool(
    "add_habit",
    {
      title: "Add a habit",
      description: "Create a recurring habit. Days are weekdays it's due (0 = Sunday … 6 = Saturday), default every day. remindAt (local HH:MM) turns on a daily reminder.",
      inputSchema: z.object({
        title: z.string().min(1).max(120),
        notes: z.string().max(1000).nullable().optional(),
        emoji: z.string().max(8).nullable().optional(),
        color: z.enum(HABIT_COLORS).optional(),
        days: z.array(z.number().int().min(0).max(6)).min(1).max(7).optional().describe("0 = Sunday … 6 = Saturday"),
        partOfDay: z.enum(PARTS_OF_DAY).optional(),
        remindAt: z.string().nullable().optional().describe("Local reminder time HH:MM (24h)"),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    },
    (args) =>
      run(async () => {
        const parsed = habitInput.safeParse(args);
        if (!parsed.success) return fail(zodMessage(parsed.error));
        const sql = db();
        const id = await createHabit(sql, parsed.data);
        const habit = (await loadState(sql)).habits.find((h) => h.id === id);
        return ok({ created: habit ? { id, title: habit.title, days: habit.days, partOfDay: habit.partOfDay, remindAt: habit.remindAt, dueToday: habit.dueToday } : { id } });
      }),
  );

  server.registerTool(
    "get_stats",
    {
      title: "Routine stats",
      description: "Every habit with its current and best streak and 30-day completion rate, perfect-day counts, tasks finished this week, and a day-by-day log for the last N days (default 30).",
      inputSchema: z.object({ days: z.number().int().min(7).max(371).optional().describe("How many days of history, default 30") }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ days }) =>
      run(async () => {
        const state = await loadState(db());
        const n = days ?? 30;
        const history = state.heat.slice(-n);
        const perfect = history.filter((d) => d.habitsDue > 0 && d.habitsDone >= d.habitsDue).length;
        const due = history.reduce((s, d) => s + d.habitsDue, 0);
        const done = history.reduce((s, d) => s + d.habitsDone, 0);
        return ok({
          today: state.today,
          totals: state.totals,
          window: { days: n, perfectDays: perfect, habitCompletion: due ? Math.round((done / due) * 1000) / 1000 : null, tasksDone: history.reduce((s, d) => s + d.tasksDone, 0) },
          habits: state.habits.map((h) => ({
            id: h.id,
            title: h.title,
            emoji: h.emoji,
            archived: h.archived,
            days: h.days,
            remindAt: h.remindAt,
            streak: h.streak,
            bestStreak: h.bestStreak,
            rate30: Math.round(h.rate30 * 1000) / 1000,
            todayStatus: h.dueToday ? (h.todayStatus ?? "pending") : "not due",
          })),
          history,
        });
      }),
  );

  for (const [name, label, remove] of [
    ["delete_task", "task", deleteTask],
    ["delete_habit", "habit", deleteHabit],
  ] as const) {
    server.registerTool(
      name,
      {
        title: `Delete a ${label}`,
        description: `Permanently delete a ${label}${label === "habit" ? " and its whole history" : ""}. This can't be undone, so check with the owner first.`,
        inputSchema: z.object({ id: z.number().int().positive().describe(`The ${label}'s id`) }),
        annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
      },
      ({ id }) => run(async () => ((await remove(db(), id)) ? ok({ deleted: { kind: label, id } }) : fail(`No ${label} with id ${id}.`))),
    );
  }

  server.registerTool(
    "list_team",
    {
      title: "Team list",
      description: "People the owner can email from the tracker, with their ids and roles, and whether the owner's email account is connected.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    () =>
      run(async () => {
        const sql = db();
        const [members, email] = await Promise.all([listMembers(sql), emailStatus(sql)]);
        return ok({ emailConnected: email.configured, sendsFrom: email.address, members });
      }),
  );

  server.registerTool(
    "send_team_message",
    {
      title: "Email the team",
      description:
        "Email one person, several, or the whole team from the owner's own account. Without confirm: true nothing is sent and you get a preview with a requestId. Show the preview to the owner, then call again with the same fields, that requestId and confirm: true. Repeating a requestId never sends twice.",
      inputSchema: z.object({
        to: z.union([z.literal("all"), z.array(z.number().int().positive()).min(1)]).describe('"all" or a list of member ids from list_team'),
        subject: z.string().min(1).max(160),
        body: z.string().min(1).max(8000).describe("Plain text. {name} becomes each person's first name."),
        critical: z.boolean().optional().describe("Marks the email as critical and high priority"),
        requestId: z.uuid().optional().describe("From the preview; required with confirm: true"),
        confirm: z.boolean().optional().describe("true only after the owner approved the preview"),
      }),
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true },
    },
    ({ confirm, requestId, ...rest }) =>
      run(async () => {
        if (confirm && !requestId) return fail("Get a preview first (leave out confirm), then pass its requestId.");
        const parsed = teamMessageInput.safeParse({ ...rest, requestId: requestId ?? crypto.randomUUID() });
        if (!parsed.success) return fail(zodMessage(parsed.error));
        const sql = db();
        const { to, subject, body, critical } = parsed.data;
        if (!confirm) {
          const [members, email] = await Promise.all([listMembers(sql), emailStatus(sql)]);
          const people = to === "all" ? members : members.filter((m) => to.includes(m.id));
          if (!people.length) return fail("Nobody on the team matches that.");
          return ok({
            sent: false,
            requestId: parsed.data.requestId,
            preview: { from: email.address, to: people.map((p) => `${p.name} <${p.email}>`), subject, body, critical },
            next: email.configured ? "Ask the owner, then call again with confirm: true and this requestId." : "The owner needs to connect an email account in the app first.",
          });
        }
        const result = await sendTeamMessage(sql, parsed.data);
        if (!result.ok) return fail(result.error);
        const { recipients } = result.message;
        const count = (s: string) => recipients.filter((r) => r.status === s).length;
        return ok({ sent: count("sent"), failed: count("failed"), stillSending: count("pending"), alreadyRequested: result.duplicate, recipients });
      }),
  );
}
