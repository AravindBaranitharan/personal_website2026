// Reminder dispatcher: finds habits whose reminder time has passed today without a check-off, and tasks
// whose reminder moment has passed, then notifies by web push (or by email when no device is subscribed).
// Each reminder is claimed in the database before it's sent, so overlapping runs never double-notify.
import type { Sql } from "./data";
import { getAdminMailer } from "./email-account";
import { adminOrigin } from "./integrations";
import { countSubscriptions, pushConfigured, sendPush, type PushResult } from "./push";
import { clockKey, dayKey, TIMEZONE, weekday } from "./time";

/** A habit reminder later than this (e.g. after an outage or a fresh deploy) is dropped instead of sent. */
const HABIT_GRACE = "3 hours";
/** Task reminders older than this are never sent. */
const TASK_GRACE = "24 hours";

type DueHabit = { id: number; title: string; emoji: string | null; remindAt: string; doneThisMonth: number };
type DueTask = { id: number; title: string; dueOn: string | null; remindAt: string; priority: number };

export type DispatchResult = {
  ok: boolean;
  day: string;
  clock: string;
  channel: "push" | "email" | "none";
  habits: number;
  tasks: number;
  push?: PushResult;
  email?: boolean;
  note?: string;
};

const emailFallbackEnabled = () => process.env.ADMIN_REMINDER_EMAIL_FALLBACK !== "off";

async function findDueHabits(sql: Sql, today: string, clock: string): Promise<DueHabit[]> {
  const rows = (await sql`
    select h.id, h.title, h.emoji, to_char(h.remind_at, 'HH24:MI') as remind_at,
           (select count(*)::int from admin_habit_logs l
             where l.habit_id = h.id and l.status = 'done' and l.day >= ${today}::date - 30) as recent_done
    from admin_habits h
    where not h.archived
      and h.remind_at is not null
      and ${weekday(today)}::smallint = any(h.days)
      and h.remind_at <= ${clock}::time
      and ${clock}::time - h.remind_at <= ${HABIT_GRACE}::interval
      and h.created_at < ((${today}::date + h.remind_at) at time zone ${TIMEZONE})
      and not exists (select 1 from admin_habit_logs l where l.habit_id = h.id and l.day = ${today}::date)
      and not exists (select 1 from admin_reminder_log r where r.habit_id = h.id and r.day = ${today}::date)
    order by h.remind_at, h.sort, h.id`) as { id: string | number; title: string; emoji: string | null; remind_at: string; recent_done: number }[];
  return rows.map((r) => ({ id: Number(r.id), title: r.title, emoji: r.emoji, remindAt: r.remind_at, doneThisMonth: Number(r.recent_done) }));
}

async function findDueTasks(sql: Sql): Promise<DueTask[]> {
  const rows = (await sql`
    select id, title, due_on::text as due_on, remind_at, priority
    from admin_tasks
    where stage <> 'done' and reminded_at is null
      and remind_at <= now() and remind_at > now() - ${TASK_GRACE}::interval
    order by remind_at, priority, id`) as { id: string | number; title: string; due_on: string | null; remind_at: string | Date; priority: number }[];
  return rows.map((r) => ({ id: Number(r.id), title: r.title, dueOn: r.due_on, remindAt: new Date(r.remind_at).toISOString(), priority: Number(r.priority) }));
}

async function claimHabits(sql: Sql, ids: number[], today: string, channel: "push" | "email"): Promise<Set<number>> {
  if (!ids.length) return new Set();
  const rows = await sql`
    insert into admin_reminder_log (habit_id, day, channel)
    select unnest(${ids}::bigint[]), ${today}::date, ${channel}
    on conflict (habit_id, day) do nothing
    returning habit_id`;
  return new Set(rows.map((r) => Number(r.habit_id)));
}

async function claimTasks(sql: Sql, ids: number[]): Promise<Set<number>> {
  if (!ids.length) return new Set();
  const rows = await sql`update admin_tasks set reminded_at = now() where id = any(${ids}::bigint[]) and reminded_at is null returning id`;
  return new Set(rows.map((r) => Number(r.id)));
}

/** Puts claimed reminders back so the next run retries them (used when nothing could be delivered). */
async function release(sql: Sql, habitIds: number[], taskIds: number[], today: string) {
  if (habitIds.length) await sql`delete from admin_reminder_log where day = ${today}::date and habit_id = any(${habitIds}::bigint[])`;
  if (taskIds.length) await sql`update admin_tasks set reminded_at = null where id = any(${taskIds}::bigint[])`;
}

const habitLine = (h: DueHabit) => `${h.emoji ? `${h.emoji} ` : ""}${h.title}`;
const fmtTime = (iso: string) => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: TIMEZONE }).format(new Date(iso));

export async function dispatchReminders(sql: Sql, now = new Date()): Promise<DispatchResult> {
  const today = dayKey(now);
  const clock = clockKey(now);
  const base = { day: today, clock };

  const [dueHabits, dueTasks] = await Promise.all([findDueHabits(sql, today, clock), findDueTasks(sql)]);
  if (!dueHabits.length && !dueTasks.length) return { ok: true, ...base, channel: "none", habits: 0, tasks: 0 };

  const subs = pushConfigured() ? await countSubscriptions(sql) : 0;
  const mailer = emailFallbackEnabled() ? await getAdminMailer(sql) : null;
  const channel = subs > 0 ? "push" : mailer ? "email" : "none";
  if (channel === "none") {
    return {
      ok: false,
      ...base,
      channel,
      habits: dueHabits.length,
      tasks: dueTasks.length,
      note: "Reminders are due but there's no push subscription and no email transport, so nothing was sent.",
    };
  }

  const claimedHabits = await claimHabits(sql, dueHabits.map((h) => h.id), today, channel);
  const claimedTasks = await claimTasks(sql, dueTasks.map((t) => t.id));
  const habits = dueHabits.filter((h) => claimedHabits.has(h.id));
  const tasks = dueTasks.filter((t) => claimedTasks.has(t.id));
  if (!habits.length && !tasks.length) return { ok: true, ...base, channel, habits: 0, tasks: 0, note: "Another run already sent these." };

  if (channel === "push") {
    const total: PushResult = { sent: 0, failed: 0, pruned: 0, subscriptions: subs };
    const deliveredHabits: number[] = [];
    const deliveredTasks: number[] = [];
    for (const h of habits) {
      const r = await sendPush(sql, {
        title: habitLine(h),
        body: h.doneThisMonth > 0 ? `It's ${h.remindAt}. ${h.doneThisMonth} done in the last 30 days, keep it going.` : `It's ${h.remindAt}. Not checked off yet.`,
        tag: `habit-${h.id}-${today}`,
        url: "/",
      });
      total.sent += r.sent;
      total.failed += r.failed;
      total.pruned += r.pruned;
      if (r.sent > 0) deliveredHabits.push(h.id);
    }
    for (const t of tasks) {
      const r = await sendPush(sql, {
        title: `${t.priority === 1 ? "‼ " : ""}${t.title}`,
        body: t.dueOn ? (t.dueOn < today ? `Overdue since ${t.dueOn}.` : t.dueOn === today ? "Due today." : `Due ${t.dueOn}.`) : `Reminder for ${fmtTime(t.remindAt)}.`,
        tag: `task-${t.id}`,
        url: "/",
        requireInteraction: t.priority === 1,
      });
      total.sent += r.sent;
      total.failed += r.failed;
      total.pruned += r.pruned;
      if (r.sent > 0) deliveredTasks.push(t.id);
    }
    // Anything no device accepted goes back in the queue for the next run (which may fall back to email).
    await release(
      sql,
      habits.map((h) => h.id).filter((id) => !deliveredHabits.includes(id)),
      tasks.map((t) => t.id).filter((id) => !deliveredTasks.includes(id)),
      today,
    );
    return { ok: total.sent > 0, ...base, channel, habits: deliveredHabits.length, tasks: deliveredTasks.length, push: total };
  }

  // Email fallback: one message for everything due in this run.
  try {
    const { subject, html, text } = renderReminderEmail(habits, tasks, today);
    await mailer!.transporter.sendMail({ ...mailer!.mailOptions, subject, html, text });
    return { ok: true, ...base, channel, habits: habits.length, tasks: tasks.length, email: true };
  } catch (err) {
    console.error("Reminder email failed:", err instanceof Error ? err.message : err);
    await release(sql, habits.map((h) => h.id), tasks.map((t) => t.id), today);
    return { ok: false, ...base, channel, habits: 0, tasks: 0, email: false, note: "The reminder email couldn't be sent; it'll be retried." };
  }
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function renderReminderEmail(habits: DueHabit[], tasks: DueTask[], today: string) {
  const items = [
    ...habits.map((h) => ({ title: habitLine(h), meta: h.remindAt, accent: "#ffe78f" })),
    ...tasks.map((t) => ({ title: t.title, meta: t.dueOn && t.dueOn < today ? `overdue · ${t.dueOn}` : fmtTime(t.remindAt), accent: "#fdc803" })),
  ];
  const subject = items.length === 1 ? `Reminder: ${items[0].title}` : `Reminders: ${items.length} things waiting`;
  const font = "-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";
  const rows = items
    .map(
      (it, i) => `<tr><td style="padding:14px 0;${i < items.length - 1 ? "border-bottom:1px solid #2e272d;" : ""}font-family:${font};font-size:15px;color:#fff7e8;">
        <span style="display:inline-block;width:8px;height:8px;border-radius:8px;background:${it.accent};margin-right:10px;"></span>${esc(it.title)}</td>
        <td align="right" style="padding:14px 0;${i < items.length - 1 ? "border-bottom:1px solid #2e272d;" : ""}font-family:ui-monospace,Menlo,monospace;font-size:12px;color:#a99f92;">${esc(it.meta)}</td></tr>`,
    )
    .join("");
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="color-scheme" content="dark"></head>
<body style="margin:0;background:#000000;" bgcolor="#000000"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#000000"><tr><td align="center" style="padding:28px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;">
<tr><td style="font-family:${font};font-size:20px;font-weight:800;color:#fff7e8;padding:0 0 18px 0;">aravind<span style="color:#fdc803;">.</span> <span style="font-weight:500;color:#a99f92;">reminder</span></td></tr>
<tr><td style="background:#171317;border-radius:16px;padding:4px 20px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table></td></tr>
<tr><td align="center" style="padding:24px 0 0 0;"><a href="${adminOrigin()}/" style="display:inline-block;background:#fdc803;color:#000000;font-family:${font};font-size:14px;font-weight:700;text-decoration:none;padding:12px 24px;border-radius:999px;">Open routine →</a></td></tr>
<tr><td align="center" style="padding:18px 0 0 0;font-family:${font};font-size:12px;color:#a99f92;">Sent by email because no device has push turned on.</td></tr>
</table></td></tr></table></body></html>`;
  const text = [subject, "", ...items.map((it) => `- ${it.title} (${it.meta})`), "", `${adminOrigin()}/`].join("\n");
  return { subject, html, text };
}
