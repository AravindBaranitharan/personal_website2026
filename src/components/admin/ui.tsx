"use client";

import type { CSSProperties, ReactNode } from "react";
import type { Habit, HabitColor } from "@/lib/admin/types";

export const COLOR_VAR: Record<HabitColor, string> = {
  pink: "var(--adm-pink)",
  lime: "var(--adm-lime)",
  sky: "var(--adm-sky)",
  amber: "var(--adm-amber)",
  violet: "var(--adm-violet)",
  mint: "var(--adm-mint)",
};

export const DAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];
export const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Progress ring. `value` is 0–1. */
export function Ring({ value, size = 168, stroke = 14, children }: { value: number; size?: number; stroke?: number; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className="adm-ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--adm-line)" strokeWidth={stroke} />
        <circle
          className="adm-ring__arc"
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={v >= 1 ? "var(--adm-lime)" : "var(--adm-pink)"}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div className="adm-ring__label">{children}</div>
    </div>
  );
}

/** The last 14 days of a habit as a row of dots. */
export function Dots({ habit }: { habit: Habit }) {
  return (
    <span className="adm-dots" aria-label={`${habit.recent.filter((r) => r.state === "done").length} of the last 14 days done`}>
      {habit.recent.map((r) => (
        <i key={r.day} data-state={r.state} title={`${r.day}: ${r.state}`} style={{ "--c": COLOR_VAR[habit.color] } as CSSProperties} />
      ))}
    </span>
  );
}

export function Streak({ n, best }: { n: number; best?: number }) {
  if (n <= 0 && !best) return null;
  return (
    <span className="adm-streak" data-hot={n >= 7 ? "" : undefined} title={best ? `Best: ${best}` : undefined}>
      <span aria-hidden="true">🔥</span> {n}
      <span className="sr-only"> day streak</span>
    </span>
  );
}

/** Initials in a circle, coloured by name so people are easy to tell apart. */
export function Avatar({ name }: { name: string }) {
  const colors = Object.values(COLOR_VAR);
  const hash = [...name].reduce((a, ch) => a + ch.codePointAt(0)!, 0);
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => [...w][0] ?? "")
    .join("")
    .toUpperCase();
  return (
    <span className="adm-avatar" aria-hidden="true" style={{ "--c": colors[hash % colors.length] } as CSSProperties}>
      {initials}
    </span>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="adm-empty">
      <p className="adm-empty__title">{title}</p>
      {children ? <div className="adm-muted">{children}</div> : null}
    </div>
  );
}

/** Small burst of confetti for check-offs. Purely decorative. */
export function Burst({ color }: { color: string }) {
  return (
    <span className="adm-burst" aria-hidden="true" style={{ "--c": color } as CSSProperties}>
      {Array.from({ length: 10 }, (_, i) => (
        <i key={i} style={{ "--a": `${i * 36}deg` } as CSSProperties} />
      ))}
    </span>
  );
}

export function formatDay(day: string, today: string): string {
  if (day === today) return "today";
  const d = new Date(`${day}T12:00:00Z`);
  const t = new Date(`${today}T12:00:00Z`);
  const diff = Math.round((d.getTime() - t.getTime()) / 86400_000);
  if (diff === 1) return "tomorrow";
  if (diff === -1) return "yesterday";
  if (diff < 0) return `${-diff}d overdue`;
  if (diff < 7) return DAY_NAMES[d.getUTCDay()];
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

export function formatTime(iso: string, timeZone: string) {
  return new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
}

export function cadenceLabel(days: number[]) {
  const s = [...days].sort().join("");
  if (s === "0123456") return "every day";
  if (s === "12345") return "weekdays";
  if (s === "06") return "weekends";
  return days
    .slice()
    .sort()
    .map((d) => DAY_NAMES[d])
    .join(" · ");
}

/** YYYY-MM-DD of an instant in a timezone. */
export function dayIn(iso: string, timeZone: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
}
