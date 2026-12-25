// Interview prep (HQ): topics, lessons, progress and spaced repetition.
import type { z } from "zod";
import type { Sql } from "./data";
import type { PrepBody, PrepCard, PrepLesson, PrepLessonMeta, PrepLevel, PrepSettings, PrepState, PrepTopic, PrepTopicMeta } from "./prep-plan";
import type { prepLessonInput, prepLessonPatch, prepReviewInput, prepSettingsInput, prepTopicInput } from "./prep-schemas";
import { addDays, dayKey, TIMEZONE } from "./time";

const DEFAULTS: PrepSettings = { pace: 4, interviewOn: null };
/** Days until a question comes back, by box. "Good" moves it up a box, "again" back to the start. */
const GAPS = [0, 1, 3, 7, 16, 35];

type Row = Record<string, unknown>;
const toLesson = (r: Row): PrepLessonMeta => ({ id: Number(r.id), level: r.level as PrepLevel, title: r.title as string, minutes: Number(r.minutes), doneOn: (r.done_on as string | null) ?? null });
const toTopic = (r: Row) => ({ id: Number(r.id), slug: r.slug as string, title: r.title as string, tagline: r.tagline as string, emoji: r.emoji as string, color: r.color as string, why: r.why as string });

async function loadSettings(sql: Sql): Promise<PrepSettings> {
  const rows = await sql`select value from admin_settings where key = 'prep_plan'`;
  return { ...DEFAULTS, ...((rows[0]?.value as Partial<PrepSettings>) ?? {}) };
}

export async function loadPrep(sql: Sql): Promise<PrepState> {
  const today = dayKey();
  const [topics, lessons, settings, cards, days] = await Promise.all([
    sql`select id, slug, title, tagline, emoji, color, why from admin_prep_topics order by position, id`,
    sql`select id, topic_id, level, title, minutes, done_on::text as done_on from admin_prep_lessons
        order by topic_id, array_position(array['basic','core','advanced','expert'], level)`,
    loadSettings(sql),
    sql`select
          count(*) filter (where r.due_on is null or r.due_on <= ${today}::date)::int as due,
          count(*) filter (where (r.reviewed_at at time zone ${TIMEZONE})::date = ${today}::date)::int as reviewed
        from admin_prep_lessons l
        cross join lateral generate_series(0, jsonb_array_length(l.body->'questions') - 1) as q(i)
        left join admin_prep_reviews r on r.lesson_id = l.id and r.question = q.i
        where l.done_on is not null`,
    sql`select distinct done_on::text as day from admin_prep_lessons where done_on is not null
        union select distinct (reviewed_at at time zone ${TIMEZONE})::date::text from admin_prep_reviews`,
  ]);
  const byTopic = new Map<number, PrepLessonMeta[]>();
  for (const l of lessons) byTopic.set(Number(l.topic_id), [...(byTopic.get(Number(l.topic_id)) ?? []), toLesson(l)]);
  const studied = new Set(days.map((d) => d.day as string));
  let streak = 0;
  for (let d = studied.has(today) ? today : addDays(today, -1); studied.has(d); d = addDays(d, -1)) streak++;
  return {
    today,
    topics: topics.map((t): PrepTopicMeta => ({ ...toTopic(t), lessons: byTopic.get(Number(t.id)) ?? [] })),
    settings,
    dueCards: Number(cards[0]?.due ?? 0),
    reviewedToday: Number(cards[0]?.reviewed ?? 0),
    streak,
  };
}

export async function loadTopic(sql: Sql, slug: string): Promise<PrepTopic | null> {
  const [topic] = await sql`select id, slug, title, tagline, emoji, color, why from admin_prep_topics where slug = ${slug}`;
  if (!topic) return null;
  const lessons = await sql`select id, level, title, minutes, done_on::text as done_on, notes, body from admin_prep_lessons where topic_id = ${topic.id}
    order by array_position(array['basic','core','advanced','expert'], level)`;
  return { ...toTopic(topic), lessons: lessons.map((l): PrepLesson => ({ ...toLesson(l), notes: l.notes as string, body: l.body as PrepBody })) };
}

export async function updateLesson(sql: Sql, id: number, patch: z.output<typeof prepLessonPatch>): Promise<boolean> {
  const notes = patch.notes ?? null;
  const done = patch.done ?? null;
  const rows = await sql`
    update admin_prep_lessons set
      notes = coalesce(${notes}::text, notes),
      done_on = case when ${done}::boolean is null then done_on when ${done}::boolean then coalesce(done_on, ${dayKey()}::date) else null end
    where id = ${id} returning id`;
  return rows.length > 0;
}

/** "due" = questions from finished lessons whose turn it is. "mock" = a random mix, also from lessons not read yet. */
export async function loadCards(sql: Sql, opts: { mode: "due" | "mock"; limit: number; topic?: string | null }): Promise<PrepCard[]> {
  const today = dayKey();
  const topic = opts.topic ?? null;
  const rows = await sql`
    select l.id as lesson_id, q.i as question, l.body->'questions'->q.i as item, l.level, t.title as topic, t.slug, coalesce(r.box, 0) as box
    from admin_prep_lessons l
    join admin_prep_topics t on t.id = l.topic_id
    cross join lateral generate_series(0, jsonb_array_length(l.body->'questions') - 1) as q(i)
    left join admin_prep_reviews r on r.lesson_id = l.id and r.question = q.i
    where (${topic}::text is null or t.slug = ${topic}::text)
      and (${opts.mode}::text = 'mock' or (l.done_on is not null and (r.due_on is null or r.due_on <= ${today}::date)))
    order by random() limit ${opts.limit}`;
  return rows.map((r) => {
    const item = r.item as { q: string; a: string };
    return { lessonId: Number(r.lesson_id), question: Number(r.question), q: item.q, a: item.a, topic: r.topic as string, slug: r.slug as string, level: r.level as PrepLevel, box: Number(r.box) };
  });
}

/** Saves how well a question went. Returns the day it comes back, or null if there's no such question. */
export async function reviewCard(sql: Sql, { lessonId, question, rating }: z.output<typeof prepReviewInput>): Promise<string | null> {
  const [found] = await sql`select coalesce(r.box, 0) as box from admin_prep_lessons l
    left join admin_prep_reviews r on r.lesson_id = l.id and r.question = ${question}
    where l.id = ${lessonId} and jsonb_array_length(l.body->'questions') > ${question}`;
  if (!found) return null;
  const now = Number(found.box);
  const box = rating === "again" ? 0 : rating === "hard" ? Math.max(1, Math.min(now, 2)) : Math.min(now + 1, GAPS.length - 1);
  const due = addDays(dayKey(), GAPS[box]);
  await sql`insert into admin_prep_reviews (lesson_id, question, box, due_on) values (${lessonId}, ${question}, ${box}, ${due}::date)
    on conflict (lesson_id, question) do update set box = excluded.box, due_on = excluded.due_on, reviewed_at = now()`;
  return due;
}

export async function saveSettings(sql: Sql, patch: z.output<typeof prepSettingsInput>) {
  const value = JSON.stringify({ ...(await loadSettings(sql)), ...patch });
  await sql`insert into admin_settings (key, value) values ('prep_plan', ${value}::jsonb)
    on conflict (key) do update set value = excluded.value, updated_at = now()`;
}

export async function saveTopic(sql: Sql, t: z.output<typeof prepTopicInput>) {
  await sql`insert into admin_prep_topics (slug, title, tagline, emoji, color, why, position)
    values (${t.slug}, ${t.title}, ${t.tagline}, ${t.emoji}, ${t.color}, ${t.why}, coalesce(${t.position ?? null}::int, (select coalesce(max(position), 0) + 1 from admin_prep_topics)))
    on conflict (slug) do update set title = excluded.title, tagline = excluded.tagline, emoji = excluded.emoji, color = excluded.color, why = excluded.why,
      position = coalesce(${t.position ?? null}::int, admin_prep_topics.position)`;
}

/** Adds a lesson, or replaces the one at that level. Progress and notes are kept. */
export async function saveLesson(sql: Sql, l: z.output<typeof prepLessonInput>): Promise<number | null> {
  const rows = await sql`insert into admin_prep_lessons (topic_id, level, title, minutes, body)
    select id, ${l.level}, ${l.title}, ${l.minutes}, ${JSON.stringify(l.body)}::jsonb from admin_prep_topics where slug = ${l.topic}
    on conflict (topic_id, level) do update set title = excluded.title, minutes = excluded.minutes, body = excluded.body, updated_at = now()
    returning id`;
  return rows.length ? Number(rows[0].id) : null;
}
