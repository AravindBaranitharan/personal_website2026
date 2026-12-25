// Loads content/hq/hq.json (built by content/hq/check.py, kept out of git) into the database.
// Safe to run again: lesson text is replaced, progress, notes and ratings stay.
import { readFile } from "node:fs/promises";
import { neon } from "@neondatabase/serverless";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set.");
const sql = neon(process.env.DATABASE_URL);
const topics = JSON.parse(await readFile(new URL("../content/hq/hq.json", import.meta.url), "utf8"));

for (const t of topics) {
  const [{ id }] = await sql`
    insert into admin_prep_topics (slug, position, title, tagline, emoji, color, why)
    values (${t.slug}, ${t.position}, ${t.title}, ${t.tagline}, ${t.emoji}, ${t.color}, ${t.why})
    on conflict (slug) do update set position = excluded.position, title = excluded.title, tagline = excluded.tagline,
      emoji = excluded.emoji, color = excluded.color, why = excluded.why
    returning id`;
  for (const { level, title, minutes, ...body } of t.lessons) {
    await sql`insert into admin_prep_lessons (topic_id, level, title, minutes, body)
      values (${id}, ${level}, ${title}, ${minutes}, ${JSON.stringify(body)}::jsonb)
      on conflict (topic_id, level) do update set title = excluded.title, minutes = excluded.minutes, body = excluded.body, updated_at = now()`;
  }
}
console.log(`Loaded ${topics.length} topics, ${topics.reduce((n, t) => n + t.lessons.length, 0)} lessons.`);
