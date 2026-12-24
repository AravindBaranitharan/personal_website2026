// Natural-ish quick add: "Call the bank tomorrow at 5pm !1 #money" →
// { title: "Call the bank", dueOn: tomorrow, remindAt: tomorrow 17:00, priority: 1, tags: ["money"] }

import type { TaskDraft } from "./api";

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const SHORT = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

function addDays(day: string, n: number) {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** ISO instant for a wall-clock time on a day in the given timezone. */
export function zonedIso(day: string, hhmm: string, timeZone: string): string {
  const guess = new Date(`${day}T${hhmm}:00Z`);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(guess);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"));
  return new Date(guess.getTime() - (asUtc - guess.getTime())).toISOString();
}

export type Parsed = TaskDraft & { title: string; chips: string[] };

export function parseQuickAdd(input: string, today: string, timeZone: string): Parsed {
  let text = ` ${input.trim()} `;
  const chips: string[] = [];
  let dueOn: string | null = null;
  let time: string | null = null;
  let priority: 1 | 2 | 3 | undefined;
  const tags: string[] = [];

  text = text.replace(/\s!([123])(?=\s)/g, (_, p) => {
    priority = Number(p) as 1 | 2 | 3;
    chips.push(["", "high", "normal", "low"][priority] + " priority");
    return " ";
  });
  text = text.replace(/\s#([\w-]{1,24})(?=\s)/g, (_, t) => {
    tags.push(t.toLowerCase());
    chips.push(`#${t.toLowerCase()}`);
    return " ";
  });
  text = text.replace(/\s(?:at\s)?(\d{1,2})(?::(\d{2}))?\s?(am|pm)(?=\s)/gi, (_, h, m, ap) => {
    let hour = Number(h) % 12;
    if (ap.toLowerCase() === "pm") hour += 12;
    time = `${String(hour).padStart(2, "0")}:${m ?? "00"}`;
    return " ";
  });
  text = text.replace(/\sat\s([01]?\d|2[0-3]):([0-5]\d)(?=\s)/gi, (_, h, m) => {
    time = `${String(h).padStart(2, "0")}:${m}`;
    return " ";
  });
  text = text.replace(/\s(today|tonight|tomorrow|tmrw)(?=\s)/gi, (_, w) => {
    dueOn = /^to(day|night)$/i.test(w) ? today : addDays(today, 1);
    if (/tonight/i.test(w) && !time) time = "20:00";
    return " ";
  });
  text = text.replace(/\s(?:on\s|next\s)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday|sun|mon|tue|wed|thu|fri|sat)(?=\s)/gi, (_, w) => {
    const key = w.toLowerCase();
    const target = WEEKDAYS.indexOf(key) >= 0 ? WEEKDAYS.indexOf(key) : SHORT.indexOf(key);
    const now = new Date(`${today}T12:00:00Z`).getUTCDay();
    dueOn = addDays(today, ((target - now + 7) % 7) || 7);
    return " ";
  });
  text = text.replace(/\sin\s(\d{1,2})\s?days?(?=\s)/gi, (_, n) => {
    dueOn = addDays(today, Number(n));
    return " ";
  });

  const finalTime = time as string | null;
  if (finalTime && !dueOn) dueOn = today;
  const finalDue = dueOn as string | null;
  if (finalDue) chips.unshift(finalDue === today ? "today" : finalDue === addDays(today, 1) ? "tomorrow" : finalDue);
  if (finalTime) chips.splice(1, 0, `⏰ ${finalTime}`);

  return {
    title: text.replace(/\s+/g, " ").trim(),
    dueOn: finalDue,
    remindAt: finalDue && finalTime ? zonedIso(finalDue, finalTime, timeZone) : null,
    priority,
    tags,
    chips,
  };
}
