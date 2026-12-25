// Data access for the admin routine tracker. Every exported function expects the caller to have
// already checked the session (see auth.ts); none of them read the request.
import type { z } from "zod";
import { getSql } from "@/lib/db";
import { emailStatus } from "./email-account";
import type { habitInput, habitPatch, taskInput, taskPatch } from "./schemas";
import { addDays, dayKey, dayRange, TIMEZONE, weekday } from "./time";
import type { AdminState, Habit, HabitColor, HeatDay, PartOfDay, Stage, Task } from "./types";

export type Sql = NonNullable<ReturnType<typeof getSql>>;

const HEAT_DAYS = 53 * 7;
const RECENT_DAYS = 14;

type HabitRow = {
  id: string | number;
  title: string;
  notes: string | null;
  emoji: string | null;
  color: HabitColor;
  days: number[];
  part_of_day: PartOfDay;
  remind_at: string | null;
  sort: number;
  archived: boolean;
  created_at: string | Date;
  created_day: string;
};

type LogRow = { habit_id: string | number; day: string; status: "done" | "skipped" };

type TaskRow = {
  id: string | number;
  title: string;
  notes: string | null;
  stage: Stage;
  priority: number;
  due_on: string | null;
  remind_at: string | Date | null;
  tags: string[];
  started_at: string | Date | null;
  completed_at: string | Date | null;
  created_at: string | Date;
};

const iso = (v: string | Date | null) => (v == null ? null : new Date(v).toISOString());

export function toTask(r: TaskRow): Task {
  return {
    id: Number(r.id),
    title: r.title,
    notes: r.notes,
    stage: r.stage,
    priority: (r.priority as 1 | 2 | 3) ?? 2,
    dueOn: r.due_on,
    remindAt: iso(r.remind_at),
    tags: r.tags ?? [],
    startedAt: iso(r.started_at),
    completedAt: iso(r.completed_at),
    createdAt: iso(r.created_at)!,
  };
}

const HABIT_COLUMNS = (sql: Sql) => sql`
  id, title, notes, emoji, color, days, part_of_day, to_char(remind_at, 'HH24:MI') as remind_at,
  sort, archived, created_at, (created_at at time zone ${TIMEZONE})::date::text as created_day`;

const TASK_COLUMNS = (sql: Sql) => sql`
  id, title, notes, stage, priority, due_on::text as due_on, remind_at, tags, started_at, completed_at, created_at`;

/** Streak = consecutive scheduled days done, walking back from today. Skips are neutral; today counts only once done. */
function streaks(row: HabitRow, logs: Map<string, "done" | "skipped">, today: string) {
  const scheduled = (d: string) => row.days.includes(weekday(d)) && d >= row.created_day;

  let streak = 0;
  for (let d = today; d >= row.created_day; d = addDays(d, -1)) {
    if (!scheduled(d)) continue;
    const s = logs.get(d);
    if (s === "done") streak++;
    else if (s === "skipped") continue;
    else if (d === today) continue; // still pending
    else break;
  }

  let best = 0;
  let run = 0;
  const start = row.created_day > addDays(today, -HEAT_DAYS) ? row.created_day : addDays(today, -HEAT_DAYS);
  for (const d of dayRange(start, today)) {
    if (!scheduled(d)) continue;
    const s = logs.get(d);
    if (s === "done") best = Math.max(best, ++run);
    else if (s === "skipped" || d === today) continue;
    else run = 0;
  }
  return { streak, best: Math.max(best, streak) };
}

function toHabit(row: HabitRow, logs: Map<string, "done" | "skipped">, today: string): Habit {
  const dueToday = row.days.includes(weekday(today));
  const recent = dayRange(addDays(today, -(RECENT_DAYS - 1)), today).map((day) => {
    const s = logs.get(day);
    if (s) return { day, state: s };
    if (!row.days.includes(weekday(day)) || day < row.created_day) return { day, state: "off" as const };
    return { day, state: day === today ? ("pending" as const) : ("missed" as const) };
  });

  let due30 = 0;
  let done30 = 0;
  for (const d of dayRange(addDays(today, -29), today)) {
    if (!row.days.includes(weekday(d)) || d < row.created_day) continue;
    const s = logs.get(d);
    if (d === today && !s) continue;
    if (s === "skipped") continue;
    due30++;
    if (s === "done") done30++;
  }

  const { streak, best } = streaks(row, logs, today);
  return {
    id: Number(row.id),
    title: row.title,
    notes: row.notes,
    emoji: row.emoji,
    color: row.color,
    days: [...row.days].sort(),
    partOfDay: row.part_of_day,
    remindAt: row.remind_at,
    sort: row.sort,
    archived: row.archived,
    createdAt: iso(row.created_at)!,
    dueToday,
    todayStatus: logs.get(today) ?? null,
    streak,
    bestStreak: best,
    recent,
    rate30: due30 ? done30 / due30 : 0,
  };
}

export async function integrationsStatus(sql: Sql): Promise<AdminState["integrations"]> {
  const env = process.env;
  return {
    email: (await emailStatus(sql)).configured,
    push: Boolean(env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY),
    // hasApiToken() refuses tokens shorter than 24 characters, so a short one counts as not configured.
    calendar: (env.ADMIN_API_TOKEN?.length ?? 0) >= 24,
    mcp: (env.ADMIN_API_TOKEN?.length ?? 0) >= 24,
  };
}

export async function loadState(sql: Sql, now = new Date()): Promise<AdminState> {
  const today = dayKey(now);
  const from = addDays(today, -(HEAT_DAYS - 1));

  const [habitRows, logRows, taskRows, doneRows, integrations] = (await Promise.all([
    sql`select ${HABIT_COLUMNS(sql)} from admin_habits order by archived, sort, id`,
    sql`select habit_id, day::text as day, status from admin_habit_logs where day >= ${from}::date`,
    sql`select ${TASK_COLUMNS(sql)} from admin_tasks
        where stage <> 'done' or completed_at > now() - interval '7 days'
        order by (stage = 'done'), priority, due_on nulls last, created_at desc
        limit 500`,
    sql`select (completed_at at time zone ${TIMEZONE})::date::text as day, count(*)::int as n
        from admin_tasks where stage = 'done' and completed_at >= (${from}::date - 1)
        group by 1`,
    integrationsStatus(sql),
  ])) as unknown as [HabitRow[], LogRow[], TaskRow[], { day: string; n: number }[], AdminState["integrations"]];

  const logsByHabit = new Map<number, Map<string, "done" | "skipped">>();
  for (const l of logRows) {
    const id = Number(l.habit_id);
    if (!logsByHabit.has(id)) logsByHabit.set(id, new Map());
    logsByHabit.get(id)!.set(l.day, l.status);
  }

  const habits = habitRows.map((r) => toHabit(r, logsByHabit.get(Number(r.id)) ?? new Map(), today));
  const tasks = taskRows.map(toTask);

  const tasksDoneByDay = new Map(doneRows.map((r) => [r.day, Number(r.n)]));
  const active = habitRows.filter((h) => !h.archived);
  const heat: HeatDay[] = dayRange(from, today).map((day) => {
    const wd = weekday(day);
    let due = 0;
    let done = 0;
    for (const h of active) {
      if (day < h.created_day || !h.days.includes(wd)) continue;
      const s = logsByHabit.get(Number(h.id))?.get(day);
      if (s === "skipped") continue;
      due++;
      if (s === "done") done++;
    }
    return { day, habitsDue: due, habitsDone: done, tasksDone: tasksDoneByDay.get(day) ?? 0 };
  });

  const perfect = (h: HeatDay) => h.habitsDue > 0 && h.habitsDone >= h.habitsDue;
  let currentPerfectStreak = 0;
  for (let i = heat.length - 1; i >= 0; i--) {
    const h = heat[i];
    if (perfect(h)) currentPerfectStreak++;
    else if (i === heat.length - 1 || h.habitsDue === 0) continue; // today still in play, rest days don't break it
    else break;
  }

  const todayHabits = habits.filter((h) => !h.archived && h.dueToday);
  const weekAgo = Date.now() - 7 * 86400_000;
  return {
    today,
    now: now.toISOString(),
    timezone: TIMEZONE,
    habits,
    tasks,
    heat,
    totals: {
      habitsDueToday: todayHabits.filter((h) => h.todayStatus !== "skipped").length,
      habitsDoneToday: todayHabits.filter((h) => h.todayStatus === "done").length,
      tasksOpen: tasks.filter((t) => t.stage !== "done").length,
      tasksDoneThisWeek: tasks.filter((t) => t.completedAt && new Date(t.completedAt).getTime() > weekAgo).length,
      perfectDays: heat.filter(perfect).length,
      currentPerfectStreak,
    },
    integrations,
  };
}

// ─── Habits ──────────────────────────────────────────────────────────────────────────────────────

export async function createHabit(sql: Sql, input: z.output<typeof habitInput>) {
  const [row] = await sql`
    insert into admin_habits (title, notes, emoji, color, days, part_of_day, remind_at, sort)
    values (${input.title}, ${input.notes ?? null}, ${input.emoji ?? null}, ${input.color ?? "pink"},
            ${input.days ?? [0, 1, 2, 3, 4, 5, 6]}::smallint[], ${input.partOfDay ?? "anytime"},
            ${input.remindAt ?? null}::time,
            coalesce((select max(sort) + 1 from admin_habits), 0))
    returning id`;
  return Number(row.id);
}

export async function updateHabit(sql: Sql, id: number, p: z.output<typeof habitPatch>) {
  const has = (k: keyof typeof p) => Object.prototype.hasOwnProperty.call(p, k);
  const rows = await sql`
    update admin_habits set
      title       = case when ${has("title")} then ${p.title ?? null} else title end,
      notes       = case when ${has("notes")} then ${p.notes ?? null} else notes end,
      emoji       = case when ${has("emoji")} then ${p.emoji ?? null} else emoji end,
      color       = case when ${has("color")} then ${p.color ?? "pink"} else color end,
      days        = case when ${has("days")} then ${p.days ?? [0, 1, 2, 3, 4, 5, 6]}::smallint[] else days end,
      part_of_day = case when ${has("partOfDay")} then ${p.partOfDay ?? "anytime"} else part_of_day end,
      remind_at   = case when ${has("remindAt")} then ${p.remindAt ?? null}::time else remind_at end,
      archived    = case when ${has("archived")} then ${p.archived ?? false} else archived end,
      sort        = case when ${has("sort")} then ${p.sort ?? 0} else sort end
    where id = ${id}
    returning id`;
  return rows.length > 0;
}

export async function deleteHabit(sql: Sql, id: number) {
  const rows = await sql`delete from admin_habits where id = ${id} returning id`;
  return rows.length > 0;
}

/** Marks a habit done or skipped for a day, or clears the mark when status is null. */
export async function logHabit(sql: Sql, id: number, day: string, status: "done" | "skipped" | null) {
  if (status === null) {
    await sql`delete from admin_habit_logs where habit_id = ${id} and day = ${day}::date`;
    return true;
  }
  const rows = await sql`
    insert into admin_habit_logs (habit_id, day, status)
    select id, ${day}::date, ${status} from admin_habits where id = ${id}
    on conflict (habit_id, day) do update set status = excluded.status, logged_at = now()
    returning habit_id`;
  return rows.length > 0;
}

// ─── Tasks ───────────────────────────────────────────────────────────────────────────────────────

export async function createTask(sql: Sql, input: z.output<typeof taskInput>) {
  const stage = input.stage ?? "todo";
  const [row] = await sql`
    insert into admin_tasks (title, notes, stage, priority, due_on, remind_at, tags, started_at, completed_at)
    values (${input.title}, ${input.notes ?? null}, ${stage}, ${input.priority ?? 2}, ${input.dueOn ?? null}::date,
            ${input.remindAt ?? null}::timestamptz, ${input.tags ?? []}::text[],
            case when ${stage} in ('doing', 'done') then now() end,
            case when ${stage} = 'done' then now() end)
    returning ${TASK_COLUMNS(sql)}`;
  return toTask(row as TaskRow);
}

/** Updates a task. Moving between stages stamps started_at / completed_at; changing the reminder re-arms it. */
export async function updateTask(sql: Sql, id: number, p: z.output<typeof taskPatch>) {
  const has = (k: keyof typeof p) => Object.prototype.hasOwnProperty.call(p, k);
  const rows = await sql`
    update admin_tasks set
      title        = case when ${has("title")} then ${p.title ?? null} else title end,
      notes        = case when ${has("notes")} then ${p.notes ?? null} else notes end,
      priority     = case when ${has("priority")} then ${p.priority ?? 2} else priority end,
      due_on       = case when ${has("dueOn")} then ${p.dueOn ?? null}::date else due_on end,
      remind_at    = case when ${has("remindAt")} then ${p.remindAt ?? null}::timestamptz else remind_at end,
      reminded_at  = case when ${has("remindAt")} then null else reminded_at end,
      tags         = case when ${has("tags")} then ${p.tags ?? []}::text[] else tags end,
      stage        = case when ${has("stage")} then ${p.stage ?? "todo"} else stage end,
      started_at   = case
                       when ${has("stage")} and ${p.stage ?? ""} = 'todo' then null
                       when ${has("stage")} and ${p.stage ?? ""} in ('doing', 'done') then coalesce(started_at, now())
                       else started_at end,
      completed_at = case
                       when ${has("stage")} and ${p.stage ?? ""} = 'done' then coalesce(completed_at, now())
                       when ${has("stage")} then null
                       else completed_at end,
      updated_at   = now()
    where id = ${id}
    returning ${TASK_COLUMNS(sql)}`;
  return rows.length ? toTask(rows[0] as TaskRow) : null;
}

export async function deleteTask(sql: Sql, id: number) {
  const rows = await sql`delete from admin_tasks where id = ${id} returning id`;
  return rows.length > 0;
}

/** Completed tasks and habit check-offs, newest first, for the track record feed. */
export async function loadHistory(sql: Sql, { days = 30 }: { days?: number } = {}) {
  const from = addDays(dayKey(), -days);
  const rows = (await sql`
    select 'task' as kind, t.id, t.title, null as emoji, null as color, t.completed_at as at,
           (t.completed_at at time zone ${TIMEZONE})::date::text as day, 'done' as status
    from admin_tasks t where t.stage = 'done' and t.completed_at >= ${from}::date
    union all
    select 'habit' as kind, h.id, h.title, h.emoji, h.color, l.logged_at as at, l.day::text as day, l.status
    from admin_habit_logs l join admin_habits h on h.id = l.habit_id where l.day >= ${from}::date
    order by day desc, at desc
    limit 300`) as { kind: "task" | "habit"; id: number; title: string; emoji: string | null; color: HabitColor | null; at: string | Date; day: string; status: string }[];
  return rows.map((r) => ({ ...r, id: Number(r.id), at: iso(r.at)! }));
}
