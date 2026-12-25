// MCP tools for interview prep (HQ).
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { getSql } from "@/lib/db";
import { loadCards, loadPrep, loadTopic, reviewCard, saveLesson, saveSettings, saveTopic, updateLesson } from "./prep";
import { buildPlan, daysBetween, PREP_LEVELS } from "./prep-plan";
import { prepBodyInput, prepLessonInput, prepReviewInput, prepSettingsInput, prepTopicInput, slugField } from "./prep-schemas";

type ToolResult = { content: { type: "text"; text: string }[]; isError?: boolean };
type Run = (fn: () => Promise<ToolResult>) => Promise<ToolResult>;
type Helpers = { run: Run; ok: (data: unknown) => ToolResult; fail: (message: string) => ToolResult };

function db() {
  const sql = getSql();
  if (!sql) throw new Error("DATABASE_URL isn't set on the server.");
  return sql;
}

export function registerPrepTools(server: McpServer, { run, ok, fail }: Helpers) {
  const read = { readOnlyHint: true, openWorldHint: false };
  const write = { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false };

  const overview = async () => {
    const prep = await loadPrep(db());
    const plan = buildPlan(prep.topics, prep.settings, prep.today);
    const name = new Map(prep.topics.flatMap((t) => t.lessons.map((l) => [l.id, { id: l.id, topic: t.slug, level: l.level, title: l.title, minutes: l.minutes, done: Boolean(l.doneOn) }] as const)));
    const lessons = prep.topics.flatMap((t) => t.lessons);
    const { interviewOn } = prep.settings;
    return {
      today: prep.today,
      todaysLessons: plan[0]?.day === prep.today ? plan[0].lessonIds.map((id) => name.get(id)) : [],
      questionsDue: prep.dueCards,
      streak: prep.streak,
      lessonsPerDay: prep.settings.pace,
      interviewOn,
      ...(interviewOn ? { daysToInterview: daysBetween(prep.today, interviewOn) } : {}),
      finishesOn: plan.at(-1)?.day ?? null,
      progress: { done: lessons.filter((l) => l.doneOn).length, total: lessons.length },
      topics: prep.topics.map((t) => ({ slug: t.slug, title: t.title, lessons: t.lessons.map((l) => ({ id: l.id, level: l.level, title: l.title, doneOn: l.doneOn })) })),
    };
  };

  server.registerTool(
    "get_prep_plan",
    { title: "Interview prep plan", description: "Today's interview prep lessons, questions due, streak, progress, and every topic with its lesson ids.", inputSchema: z.object({}), annotations: read },
    () => run(async () => ok(await overview())),
  );

  server.registerTool(
    "get_prep_lesson",
    {
      title: "Read a prep lesson",
      description: "One full lesson: explanation, flow chart, Python code, parameters, pitfalls, interview questions with answers, sources and the owner's notes.",
      inputSchema: z.object({ topic: slugField.describe("Topic slug from get_prep_plan"), level: z.enum(PREP_LEVELS) }),
      annotations: read,
    },
    ({ topic, level }) =>
      run(async () => {
        const lesson = (await loadTopic(db(), topic))?.lessons.find((l) => l.level === level);
        return lesson ? ok(lesson) : fail(`No ${level} lesson for "${topic}".`);
      }),
  );

  server.registerTool(
    "update_prep_lesson",
    {
      title: "Mark a prep lesson",
      description: "Mark a lesson done or not done, or replace the owner's notes on it.",
      inputSchema: z.object({ id: z.number().int().positive().describe("Lesson id from get_prep_plan"), done: z.boolean().optional(), notes: z.string().max(8000).optional().describe("Replaces the existing notes") }),
      annotations: write,
    },
    ({ id, ...patch }) =>
      run(async () => {
        if (patch.done === undefined && patch.notes === undefined) return fail("Pass done or notes.");
        if (!(await updateLesson(db(), id, patch))) return fail(`No lesson with id ${id}.`);
        const { todaysLessons, progress, questionsDue } = await overview();
        return ok({ updated: id, todaysLessons, progress, questionsDue });
      }),
  );

  server.registerTool(
    "get_prep_questions",
    {
      title: "Interview questions",
      description:
        "Questions to quiz the owner with, answers included. due = spaced repetition from finished lessons; mock = random mix. Ask one at a time, wait for their answer, compare it with the model answer, then save it with rate_prep_question.",
      inputSchema: z.object({ mode: z.enum(["due", "mock"]).optional().describe("Default due"), topic: slugField.optional(), limit: z.number().int().min(1).max(30).optional().describe("Default 5") }),
      annotations: read,
    },
    ({ mode, topic, limit }) => run(async () => ok({ questions: await loadCards(db(), { mode: mode ?? "due", topic, limit: limit ?? 5 }) })),
  );

  server.registerTool(
    "rate_prep_question",
    {
      title: "Rate an answer",
      description: "Save how an interview answer went. again = asked again today, hard = in a day or a few, good = later each time.",
      inputSchema: prepReviewInput,
      annotations: { ...write, idempotentHint: false },
    },
    (input) =>
      run(async () => {
        const due = await reviewCard(db(), input);
        return due ? ok({ saved: true, comesBackOn: due }) : fail("No such question.");
      }),
  );

  server.registerTool(
    "set_prep_plan",
    {
      title: "Change the prep plan",
      description: "Set lessons per day (1, 2 or 4; 4 is a full topic a day) and the interview date (null clears it).",
      inputSchema: prepSettingsInput,
      annotations: write,
    },
    (input) =>
      run(async () => {
        if (input.pace === undefined && input.interviewOn === undefined) return fail("Pass pace or interviewOn.");
        await saveSettings(db(), input);
        const { lessonsPerDay, interviewOn, finishesOn, todaysLessons } = await overview();
        return ok({ lessonsPerDay, interviewOn, finishesOn, todaysLessons });
      }),
  );

  server.registerTool(
    "save_prep_topic",
    {
      title: "Add or edit a prep topic",
      description: "Create a topic, or change the details of the one with this slug. Then add lessons with save_prep_lesson.",
      inputSchema: prepTopicInput,
      annotations: write,
    },
    (input) =>
      run(async () => {
        await saveTopic(db(), input);
        return ok({ saved: input.slug });
      }),
  );

  server.registerTool(
    "save_prep_lesson",
    {
      title: "Add or replace a prep lesson",
      description:
        "Write the lesson for one level of a topic (basic, core, advanced, expert). Replaces the lesson already at that level but keeps progress and notes, so check with the owner before replacing. Read one with get_prep_lesson first to match its shape and depth.",
      inputSchema: z.object({ ...prepLessonInput.shape, body: prepBodyInput }),
      annotations: { ...write, destructiveHint: true },
    },
    (input) =>
      run(async () => {
        const id = await saveLesson(db(), input);
        return id ? ok({ saved: { id, topic: input.topic, level: input.level } }) : fail(`No topic "${input.topic}". Create it with save_prep_topic first.`);
      }),
  );
}
