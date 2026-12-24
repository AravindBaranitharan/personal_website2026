// The morning digest email: today's habits, open tasks, streaks and yesterday's score, rendered as a
// table-based HTML email with inline styles (Gmail, Apple Mail and Outlook strip <style> blocks unevenly).
import { adminOrigin } from "./integrations";
import { addDays, TIMEZONE } from "./time";
import type { AdminState, Habit, Task } from "./types";

const C = {
  bg: "#0b0b0b",
  card: "#161616",
  line: "#262626",
  text: "#ffffff",
  muted: "#8d8d8d",
  pink: "#ff2dab",
  lime: "#d4ff3f",
} as const;

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";
const MONO = "ui-monospace,SFMono-Regular,Menlo,Consolas,monospace";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const PART_ORDER = { morning: 0, afternoon: 1, evening: 2, anytime: 3 } as const;

export type DigestSections = {
  today: string;
  dateLabel: string;
  habits: Habit[];
  overdue: Task[];
  dueToday: Task[];
  doing: Task[];
  streaks: Habit[];
  yesterday: { done: number; due: number; tasksDone: number; perfect: boolean };
  perfectStreak: number;
};

export function digestSections(state: AdminState): DigestSections {
  const { today } = state;
  const habits = state.habits
    .filter((h) => !h.archived && h.dueToday)
    .sort((a, b) => PART_ORDER[a.partOfDay] - PART_ORDER[b.partOfDay] || (a.remindAt ?? "99").localeCompare(b.remindAt ?? "99") || a.sort - b.sort);
  const open = state.tasks.filter((t) => t.stage !== "done");
  const byPriority = (a: Task, b: Task) => a.priority - b.priority || (a.dueOn ?? "9").localeCompare(b.dueOn ?? "9");
  const overdue = open.filter((t) => t.dueOn && t.dueOn < today).sort(byPriority);
  const dueToday = open.filter((t) => t.dueOn === today).sort(byPriority);
  const doing = open.filter((t) => t.stage === "doing" && !(t.dueOn && t.dueOn <= today)).sort(byPriority);
  const streaks = state.habits
    .filter((h) => !h.archived && h.streak > 0)
    .sort((a, b) => b.streak - a.streak)
    .slice(0, 5);

  const yKey = addDays(today, -1);
  const y = state.heat.find((d) => d.day === yKey) ?? { habitsDone: 0, habitsDue: 0, tasksDone: 0 };
  const dateLabel = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${today}T12:00:00Z`));

  return {
    today,
    dateLabel,
    habits,
    overdue,
    dueToday,
    doing,
    streaks,
    yesterday: { done: y.habitsDone, due: y.habitsDue, tasksDone: y.tasksDone, perfect: y.habitsDue > 0 && y.habitsDone >= y.habitsDue },
    perfectStreak: state.totals.currentPerfectStreak,
  };
}

const daysLate = (today: string, due: string) => Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${due}T00:00:00Z`)) / 86400_000);

function sectionTitle(label: string, count: number, accent: string) {
  return `<tr><td style="padding:28px 0 10px 0;font-family:${MONO};font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${C.muted};">
    <span style="display:inline-block;width:8px;height:8px;border-radius:8px;background:${accent};margin-right:8px;vertical-align:middle;"></span>${esc(label)}
    <span style="color:${accent};">&nbsp;${count}</span></td></tr>`;
}

function card(rows: string) {
  return `<tr><td style="background:${C.card};border-radius:16px;padding:6px 20px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows}</table></td></tr>`;
}

function row(left: string, right: string, last: boolean) {
  return `<tr><td style="padding:14px 0;${last ? "" : `border-bottom:1px solid ${C.line};`}font-family:${FONT};font-size:15px;line-height:1.4;color:${C.text};">${left}</td>
    <td align="right" style="padding:14px 0 14px 12px;${last ? "" : `border-bottom:1px solid ${C.line};`}font-family:${MONO};font-size:12px;color:${C.muted};white-space:nowrap;">${right}</td></tr>`;
}

function habitRows(habits: Habit[]) {
  return habits
    .map((h, i) => {
      const status =
        h.todayStatus === "done"
          ? `<span style="color:${C.lime};">done</span>`
          : h.todayStatus === "skipped"
            ? "skipped"
            : h.remindAt
              ? esc(h.remindAt)
              : esc(h.partOfDay);
      const streak = h.streak > 0 ? `<span style="color:${C.pink};font-family:${MONO};font-size:12px;">&nbsp;&nbsp;${h.streak}d streak</span>` : "";
      return row(`${h.emoji ? `${esc(h.emoji)}&nbsp;&nbsp;` : ""}${esc(h.title)}${streak}`, status, i === habits.length - 1);
    })
    .join("");
}

function taskRows(tasks: Task[], today: string, kind: "overdue" | "today" | "doing") {
  return tasks
    .map((t, i) => {
      const flag = t.priority === 1 ? `<span style="color:${C.pink};font-weight:700;">!&nbsp;</span>` : "";
      const right =
        kind === "overdue" && t.dueOn
          ? `<span style="color:${C.pink};">${daysLate(today, t.dueOn)}d late</span>`
          : kind === "doing"
            ? t.dueOn
              ? `due ${esc(t.dueOn.slice(5))}`
              : "in progress"
            : t.remindAt
              ? new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: TIMEZONE }).format(new Date(t.remindAt))
              : "today";
      const tags = t.tags.length ? `<br><span style="font-family:${MONO};font-size:11px;color:${C.muted};">${t.tags.map((x) => `#${esc(x)}`).join(" ")}</span>` : "";
      return row(`${flag}${esc(t.title)}${tags}`, right, i === tasks.length - 1);
    })
    .join("");
}

export function renderDigest(state: AdminState): { subject: string; html: string; text: string } {
  const s = digestSections(state);
  const origin = adminOrigin();
  const pct = s.yesterday.due ? Math.round((s.yesterday.done / s.yesterday.due) * 100) : null;
  const habitsLeft = s.habits.filter((h) => !h.todayStatus).length;
  const subjectBits = [`${habitsLeft} habit${habitsLeft === 1 ? "" : "s"}`];
  if (s.dueToday.length) subjectBits.push(`${s.dueToday.length} due today`);
  if (s.overdue.length) subjectBits.push(`${s.overdue.length} overdue`);
  const subject = `Today · ${subjectBits.join(" · ")}`;

  const scoreLine = pct === null ? "Rest day" : s.yesterday.perfect ? "Perfect day" : `${pct}% of habits`;
  const empty = (msg: string) => card(`<tr><td style="padding:16px 0;font-family:${FONT};font-size:14px;color:${C.muted};">${esc(msg)}</td></tr>`);

  const sections: string[] = [];
  sections.push(sectionTitle("Habits today", s.habits.length, C.lime));
  sections.push(s.habits.length ? card(habitRows(s.habits)) : empty("Nothing scheduled. Enjoy the day off."));
  if (s.overdue.length) sections.push(sectionTitle("Overdue", s.overdue.length, C.pink), card(taskRows(s.overdue, s.today, "overdue")));
  sections.push(sectionTitle("Due today", s.dueToday.length, C.lime));
  sections.push(s.dueToday.length ? card(taskRows(s.dueToday, s.today, "today")) : empty("No deadlines today."));
  if (s.doing.length) sections.push(sectionTitle("In progress", s.doing.length, C.text), card(taskRows(s.doing, s.today, "doing")));
  if (s.streaks.length) {
    const max = Math.max(...s.streaks.map((h) => h.streak));
    const bars = s.streaks
      .map(
        (h, i) => `<tr><td style="padding:12px 0 4px 0;font-family:${FONT};font-size:14px;color:${C.text};">${h.emoji ? `${esc(h.emoji)}&nbsp;&nbsp;` : ""}${esc(h.title)}</td>
          <td align="right" style="padding:12px 0 4px 0;font-family:${MONO};font-size:12px;color:${C.pink};">${h.streak}d <span style="color:${C.muted};">/ best ${h.bestStreak}</span></td></tr>
          <tr><td colspan="2" style="padding:0 0 ${i === s.streaks.length - 1 ? 14 : 8}px 0;">
            <div style="height:4px;border-radius:4px;background:${C.line};"><div style="height:4px;border-radius:4px;width:${Math.max(6, Math.round((h.streak / max) * 100))}%;background:${C.pink};"></div></div></td></tr>`,
      )
      .join("");
    sections.push(sectionTitle("Streaks", s.streaks.length, C.pink), card(bars));
  }

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:${C.bg};" bgcolor="${C.bg}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.bg};">${esc(`${scoreLine} yesterday. ${subjectBits.join(", ")} on the list.`)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.bg}" style="background:${C.bg};">
<tr><td align="center" style="padding:32px 16px 48px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
  <tr><td style="padding:0 0 28px 0;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
      <td style="font-family:${FONT};font-size:22px;font-weight:800;letter-spacing:-0.5px;color:${C.text};">aravind<span style="color:${C.pink};">.</span> <span style="font-weight:500;color:${C.muted};">routine</span></td>
      <td align="right" style="font-family:${MONO};font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${C.muted};">${esc(s.today)}</td>
    </tr></table>
  </td></tr>
  <tr><td style="font-family:${FONT};font-size:40px;line-height:1.05;font-weight:800;letter-spacing:-1.5px;color:${C.text};padding:0 0 8px 0;">Good morning<span style="color:${C.pink};">.</span></td></tr>
  <tr><td style="font-family:${FONT};font-size:16px;color:${C.muted};padding:0 0 28px 0;">${esc(s.dateLabel)}. Here's the day.</td></tr>
  <tr><td style="background:${C.lime};border-radius:16px;padding:22px 24px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
      <td valign="bottom" style="font-family:${MONO};font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#0b0b0b;">Yesterday<br>
        <span style="font-family:${FONT};font-size:44px;line-height:1.1;font-weight:800;letter-spacing:-1.5px;text-transform:none;">${s.yesterday.due ? `${s.yesterday.done}/${s.yesterday.due}` : "–"}</span></td>
      <td valign="bottom" align="right" style="font-family:${FONT};font-size:14px;line-height:1.6;color:#0b0b0b;">
        <strong>${esc(scoreLine)}</strong><br>${s.yesterday.tasksDone} task${s.yesterday.tasksDone === 1 ? "" : "s"} shipped<br>${s.perfectStreak > 0 ? `${s.perfectStreak}-day perfect streak` : "&nbsp;"}</td>
    </tr></table>
  </td></tr>
  ${sections.join("\n  ")}
  <tr><td align="center" style="padding:36px 0 0 0;">
    <a href="${origin}/" style="display:inline-block;background:${C.pink};color:#0b0b0b;font-family:${FONT};font-size:15px;font-weight:700;text-decoration:none;padding:14px 28px;border-radius:999px;">Open routine →</a>
  </td></tr>
  <tr><td align="center" style="padding:28px 0 0 0;font-family:${MONO};font-size:11px;color:${C.muted};">Your morning digest from the admin app · ${esc(state.timezone)}</td></tr>
</table></td></tr></table></body></html>`;

  const lines = [
    `Good morning. ${s.dateLabel}.`,
    `Yesterday: ${s.yesterday.due ? `${s.yesterday.done}/${s.yesterday.due} habits` : "rest day"}, ${s.yesterday.tasksDone} tasks done.`,
    "",
    `HABITS TODAY (${s.habits.length})`,
    ...s.habits.map((h) => `- ${h.emoji ? `${h.emoji} ` : ""}${h.title}${h.remindAt ? ` @ ${h.remindAt}` : ""}${h.todayStatus ? ` [${h.todayStatus}]` : ""}${h.streak ? ` (${h.streak}d streak)` : ""}`),
  ];
  if (s.overdue.length) lines.push("", `OVERDUE (${s.overdue.length})`, ...s.overdue.map((t) => `- ${t.title} (due ${t.dueOn})`));
  lines.push("", `DUE TODAY (${s.dueToday.length})`, ...s.dueToday.map((t) => `- ${t.title}`));
  if (s.doing.length) lines.push("", `IN PROGRESS (${s.doing.length})`, ...s.doing.map((t) => `- ${t.title}`));
  lines.push("", `Open: ${origin}/`);

  return { subject, html, text: lines.join("\n") };
}
