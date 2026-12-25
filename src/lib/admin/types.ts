// Shapes shared by the admin API and the admin UI.

export const HABIT_COLORS = ["pink", "lime", "sky", "amber", "violet", "mint"] as const;
export type HabitColor = (typeof HABIT_COLORS)[number];

export const PARTS_OF_DAY = ["morning", "afternoon", "evening", "anytime"] as const;
export type PartOfDay = (typeof PARTS_OF_DAY)[number];

export const STAGES = ["todo", "doing", "done"] as const;
export type Stage = (typeof STAGES)[number];

export type Habit = {
  id: number;
  title: string;
  notes: string | null;
  emoji: string | null;
  color: HabitColor;
  days: number[];
  partOfDay: PartOfDay;
  remindAt: string | null; // HH:MM
  sort: number;
  archived: boolean;
  createdAt: string;
  /** Derived: */
  dueToday: boolean;
  todayStatus: "done" | "skipped" | null;
  streak: number;
  bestStreak: number;
  /** Last 14 days, oldest first: "done" | "skipped" | "missed" | "off" (not scheduled) | "pending" (today, not yet). */
  recent: { day: string; state: "done" | "skipped" | "missed" | "off" | "pending" }[];
  /** Share of scheduled days done over the last 30 days, 0–1. */
  rate30: number;
};

export type Task = {
  id: number;
  title: string;
  notes: string | null;
  stage: Stage;
  priority: 1 | 2 | 3;
  dueOn: string | null;
  remindAt: string | null; // ISO
  tags: string[];
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
};

export type HeatDay = { day: string; habitsDone: number; habitsDue: number; tasksDone: number };

export type AdminState = {
  today: string;
  now: string;
  timezone: string;
  habits: Habit[];
  tasks: Task[]; // open tasks plus tasks finished in the last 7 days
  heat: HeatDay[]; // last 53 weeks, oldest first
  totals: {
    habitsDoneToday: number;
    habitsDueToday: number;
    tasksOpen: number;
    tasksDoneThisWeek: number;
    perfectDays: number; // all due habits done, all time in the heat window
    currentPerfectStreak: number;
  };
  integrations: { email: boolean; push: boolean; calendar: boolean; mcp: boolean };
};

export type TeamMember = { id: number; name: string; email: string; role: string | null };
export type TeamRecipient = { name: string; email: string; status: "pending" | "sent" | "failed" };
export type TeamMessage = { id: number; subject: string; body: string; critical: boolean; recipients: TeamRecipient[]; createdAt: string };
export type EmailStatus = { configured: boolean; source: "app" | "env" | null; address: string | null; fromName: string | null };
export type TeamData = { members: TeamMember[]; messages: TeamMessage[]; email: EmailStatus };
