// iCalendar (RFC 5545) feed of the routine: habits as weekly recurring events, open tasks as all-day or
// timed events, each with a VALARM. Output uses CRLF line endings, 75-octet line folding and TEXT escaping.
import { adminOrigin } from "./integrations";
import { addDays, dayKey, weekday } from "./time";
import type { AdminState, Habit, HabitColor, Task } from "./types";

const PRODID = "-//aravindbaranitharan.in//aravind. routine//EN";
const UID_DOMAIN = "routine.aravindbaranitharan.in";
const HABIT_MINUTES = 15;
const TASK_MINUTES = 30;
const BYDAY = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
// RFC 7986 COLOR takes CSS3 colour names.
const CSS_COLOR: Record<HabitColor, string> = {
  pink: "hotpink",
  lime: "greenyellow",
  sky: "skyblue",
  amber: "orange",
  violet: "violet",
  mint: "mediumaquamarine",
};

/** TEXT value escaping (RFC 5545 §3.3.11). */
export function escapeText(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r\n|\r|\n/g, "\\n");
}

const encoder = new TextEncoder();

/** Folds a content line to at most 75 octets per physical line without splitting UTF-8 sequences (§3.1). */
export function foldLine(line: string): string {
  if (encoder.encode(line).length <= 75) return line;
  const out: string[] = [];
  let current = "";
  let bytes = 0;
  let limit = 75;
  for (const ch of line) {
    const n = encoder.encode(ch).length;
    if (bytes + n > limit) {
      out.push(current);
      current = ch;
      bytes = n;
      limit = 74; // continuation lines start with a space
    } else {
      current += ch;
      bytes += n;
    }
  }
  out.push(current);
  return out.join("\r\n ");
}

const pad = (n: number, w = 2) => String(n).padStart(w, "0");
const dateValue = (day: string) => day.replace(/-/g, "");
const utcStamp = (d: Date) =>
  `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;

/** Local wall-clock "YYYYMMDDTHHMMSS" for a day + HH:MM, plus an optional minute offset (rolls over midnight). */
function localStamp(day: string, hhmm: string, plusMinutes = 0): string {
  const [h, m] = hhmm.split(":").map(Number);
  const d = new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)), h, m + plusMinutes));
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00`;
}

// ─── VTIMEZONE ──────────────────────────────────────────────────────────────────────────────────

/** UTC offset of `timeZone` at an instant, in minutes. */
const offsetFormats = new Map<string, Intl.DateTimeFormat>();
function offsetMinutes(at: Date, timeZone: string): number {
  let fmt = offsetFormats.get(timeZone);
  if (!fmt) offsetFormats.set(timeZone, (fmt = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" })));
  const name = fmt.formatToParts(at).find((p) => p.type === "timeZoneName")?.value ?? "GMT";
  const m = /GMT([+-])(\d{2}):?(\d{2})?/.exec(name);
  if (!m) return 0;
  return (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] ?? 0));
}

const fmtOffset = (min: number) => `${min < 0 ? "-" : "+"}${pad(Math.floor(Math.abs(min) / 60))}${pad(Math.abs(min) % 60)}`;

/** Wall-clock stamp of an instant viewed at a fixed offset. */
const wallStamp = (at: Date, offset: number) => utcStamp(new Date(at.getTime() + offset * 60_000)).slice(0, -1);

/**
 * A VTIMEZONE for `timeZone`. Zones without DST (Asia/Kolkata) get a single STANDARD block; zones with DST get
 * one block per transition from last year through next year, found by scanning offsets.
 */
export function vtimezone(timeZone: string, now = new Date()): string[] {
  const year = now.getUTCFullYear();
  const start = Date.UTC(year - 1, 0, 1);
  const end = Date.UTC(year + 2, 0, 1);
  const transitions: { at: Date; from: number; to: number }[] = [];
  let prev = offsetMinutes(new Date(start), timeZone);
  for (let t = start + 86400_000; t <= end; t += 86400_000) {
    const cur = offsetMinutes(new Date(t), timeZone);
    if (cur === prev) continue;
    let lo = t - 86400_000;
    let hi = t;
    while (hi - lo > 60_000) {
      const mid = lo + Math.floor((hi - lo) / 120_000) * 60_000;
      if (offsetMinutes(new Date(mid), timeZone) === prev) lo = mid;
      else hi = mid;
    }
    transitions.push({ at: new Date(hi), from: prev, to: cur });
    prev = cur;
  }

  const initial = offsetMinutes(new Date(start), timeZone);
  const standard = Math.min(initial, ...transitions.map((x) => x.to));
  const block = (type: "STANDARD" | "DAYLIGHT", dtstart: string, from: number, to: number) => [
    `BEGIN:${type}`,
    `DTSTART:${dtstart}`,
    `TZOFFSETFROM:${fmtOffset(from)}`,
    `TZOFFSETTO:${fmtOffset(to)}`,
    `END:${type}`,
  ];

  const lines = ["BEGIN:VTIMEZONE", `TZID:${timeZone}`, `X-LIC-LOCATION:${timeZone}`];
  lines.push(...block(initial > standard ? "DAYLIGHT" : "STANDARD", "19700101T000000", initial, initial));
  for (const tr of transitions) lines.push(...block(tr.to > standard ? "DAYLIGHT" : "STANDARD", wallStamp(tr.at, tr.from), tr.from, tr.to));
  lines.push("END:VTIMEZONE");
  return lines;
}

// ─── Events ─────────────────────────────────────────────────────────────────────────────────────

function alarm(description: string, trigger: string): string[] {
  return ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${escapeText(description)}`, `TRIGGER:${trigger}`, "END:VALARM"];
}

/** First day on or after `from` that falls on one of `days`. */
function firstScheduledDay(from: string, days: number[]): string {
  let d = from;
  for (let i = 0; i < 7 && !days.includes(weekday(d)); i++) d = addDays(d, 1);
  return d;
}

function habitEvent(h: Habit, tz: string, stamp: string, origin: string): string[] {
  const days = [...new Set(h.days)].sort();
  if (!days.length) return [];
  const created = dayKey(new Date(h.createdAt), tz);
  const first = firstScheduledDay(created, days);
  const summary = `${h.emoji ? `${h.emoji} ` : ""}${h.title}`;
  const rrule = days.length === 7 ? "RRULE:FREQ=DAILY" : `RRULE:FREQ=WEEKLY;BYDAY=${days.map((d) => BYDAY[d]).join(",")}`;
  const notes = [h.notes, `Routine habit · ${h.partOfDay}${h.streak ? ` · ${h.streak}-day streak` : ""}`].filter(Boolean).join("\n\n");

  const lines = ["BEGIN:VEVENT", `UID:habit-${h.id}@${UID_DOMAIN}`, `DTSTAMP:${stamp}`, `CREATED:${utcStamp(new Date(h.createdAt))}`, `SUMMARY:${escapeText(summary)}`];
  if (h.remindAt) {
    lines.push(`DTSTART;TZID=${tz}:${localStamp(first, h.remindAt)}`, `DTEND;TZID=${tz}:${localStamp(first, h.remindAt, HABIT_MINUTES)}`);
  } else {
    lines.push(`DTSTART;VALUE=DATE:${dateValue(first)}`, `DTEND;VALUE=DATE:${dateValue(addDays(first, 1))}`);
  }
  lines.push(rrule, `DESCRIPTION:${escapeText(notes)}`, `URL:${origin}/`, "CATEGORIES:Habit", `COLOR:${CSS_COLOR[h.color] ?? "hotpink"}`, "TRANSP:TRANSPARENT");
  if (h.remindAt) lines.push(...alarm(summary, "PT0M"));
  lines.push("END:VEVENT");
  return lines;
}

function taskEvent(t: Task, stamp: string, origin: string): string[] {
  if (!t.dueOn && !t.remindAt) return [];
  const summary = `${t.priority === 1 ? "‼ " : ""}${t.title}`;
  const notes = [t.notes, `Task · ${t.stage}${t.dueOn ? ` · due ${t.dueOn}` : ""}`].filter(Boolean).join("\n\n");
  const lines = ["BEGIN:VEVENT", `UID:task-${t.id}@${UID_DOMAIN}`, `DTSTAMP:${stamp}`, `CREATED:${utcStamp(new Date(t.createdAt))}`, `SUMMARY:${escapeText(summary)}`];
  if (t.remindAt) {
    const start = new Date(t.remindAt);
    lines.push(`DTSTART:${utcStamp(start)}`, `DTEND:${utcStamp(new Date(start.getTime() + TASK_MINUTES * 60_000))}`);
  } else {
    lines.push(`DTSTART;VALUE=DATE:${dateValue(t.dueOn!)}`, `DTEND;VALUE=DATE:${dateValue(addDays(t.dueOn!, 1))}`);
  }
  lines.push(
    `DESCRIPTION:${escapeText(notes)}`,
    `URL:${origin}/`,
    `CATEGORIES:${["Task", ...t.tags].map(escapeText).join(",")}`,
    `PRIORITY:${t.priority === 1 ? 1 : t.priority === 2 ? 5 : 9}`,
    `STATUS:${t.stage === "doing" ? "CONFIRMED" : "TENTATIVE"}`,
    "TRANSP:TRANSPARENT",
    // Timed tasks alert at the reminder moment; all-day tasks at 09:00 on the due date.
    ...alarm(summary, t.remindAt ? "PT0M" : "PT9H"),
    "END:VEVENT",
  );
  return lines;
}

export function renderCalendar(state: AdminState, now = new Date()): string {
  const tz = state.timezone;
  const stamp = utcStamp(now);
  const origin = adminOrigin();
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:${PRODID}`,
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:aravind. routine",
    `X-WR-CALDESC:${escapeText("Habits and tasks from the admin app")}`,
    `X-WR-TIMEZONE:${tz}`,
    "NAME:aravind. routine",
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
    "X-PUBLISHED-TTL:PT1H",
    ...vtimezone(tz, now),
  ];
  for (const h of state.habits) if (!h.archived) lines.push(...habitEvent(h, tz, stamp, origin));
  for (const t of state.tasks) if (t.stage !== "done") lines.push(...taskEvent(t, stamp, origin));
  lines.push("END:VCALENDAR");
  return lines.map(foldLine).join("\r\n") + "\r\n";
}
