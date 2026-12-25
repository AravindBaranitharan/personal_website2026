-- Blog feedback: threaded comments and one star rating per visitor per post.
-- Apply with `npm run db:migrate` (idempotent).

create table if not exists blog_comments (
  id          bigint generated always as identity primary key,
  post_slug   text        not null,
  parent_id   bigint      references blog_comments (id) on delete cascade,
  concept     text,                         -- section id the comment is about; null = the whole post
  author_name text        not null check (char_length(author_name) between 2 and 60),
  body        text        not null check (char_length(body) between 2 and 2000),
  visitor_id  uuid        not null,         -- anonymous id from the ar_vid cookie
  ip_hash     text        not null,         -- salted hash, only used for rate limiting
  hidden      boolean     not null default false, -- moderation: set true to remove a comment
  created_at  timestamptz not null default now()
);

create index if not exists blog_comments_post_idx on blog_comments (post_slug, created_at);
create index if not exists blog_comments_rate_idx on blog_comments (ip_hash, created_at);

create table if not exists blog_ratings (
  post_slug  text        not null,
  visitor_id uuid        not null,
  stars      smallint    not null check (stars between 1 and 5),
  ip_hash    text        not null,
  updated_at timestamptz not null default now(),
  primary key (post_slug, visitor_id)
);

-- ─── Admin: personal routine tracker (admin.aravindbaranitharan.in) ─────────────────────────────
-- Single owner, no user ids. Days are calendar dates in ADMIN_TIMEZONE (default Asia/Kolkata).

-- Habits: recurring routine items scheduled on chosen weekdays.
create table if not exists admin_habits (
  id          bigint generated always as identity primary key,
  title       text        not null check (char_length(title) between 1 and 120),
  notes       text        check (notes is null or char_length(notes) <= 1000),
  emoji       text        check (emoji is null or char_length(emoji) <= 8),
  color       text        not null default 'pink' check (color in ('pink', 'lime', 'sky', 'amber', 'violet', 'mint')),
  days        smallint[]  not null default '{0,1,2,3,4,5,6}', -- weekdays it's due, 0 = Sunday
  part_of_day text        not null default 'anytime' check (part_of_day in ('morning', 'afternoon', 'evening', 'anytime')),
  remind_at   time,                                         -- local reminder time, null = no reminder
  sort        integer     not null default 0,
  archived    boolean     not null default false,
  created_at  timestamptz not null default now()
);

-- One row per habit per day it was checked off (or deliberately skipped).
create table if not exists admin_habit_logs (
  habit_id  bigint      not null references admin_habits (id) on delete cascade,
  day       date        not null,
  status    text        not null default 'done' check (status in ('done', 'skipped')),
  logged_at timestamptz not null default now(),
  primary key (habit_id, day)
);

create index if not exists admin_habit_logs_day_idx on admin_habit_logs (day);

-- Tasks: one-off work that moves through stages todo → doing → done.
create table if not exists admin_tasks (
  id           bigint generated always as identity primary key,
  title        text        not null check (char_length(title) between 1 and 200),
  notes        text        check (notes is null or char_length(notes) <= 4000),
  stage        text        not null default 'todo' check (stage in ('todo', 'doing', 'done')),
  priority     smallint    not null default 2 check (priority between 1 and 3), -- 1 = high
  due_on       date,
  remind_at    timestamptz,                                -- exact reminder moment, null = none
  reminded_at  timestamptz,                                -- set once the reminder has gone out
  tags         text[]      not null default '{}',
  started_at   timestamptz,
  completed_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists admin_tasks_stage_idx on admin_tasks (stage, due_on);
create index if not exists admin_tasks_done_idx on admin_tasks (completed_at) where stage = 'done';

-- Login attempts, for rate limiting the admin password form.
create table if not exists admin_login_attempts (
  ip_hash    text        not null,
  ok         boolean     not null,
  created_at timestamptz not null default now()
);

create index if not exists admin_login_attempts_idx on admin_login_attempts (ip_hash, created_at);

-- ─── Admin: reminders and connectors ─────────────────────────────────────────────────────────────

-- Web push subscriptions, one per browser/device that enabled notifications in the admin app.
create table if not exists admin_push_subscriptions (
  id           bigint generated always as identity primary key,
  endpoint     text        not null unique,
  p256dh       text        not null,
  auth         text        not null,
  user_agent   text,
  created_at   timestamptz not null default now(),
  last_sent_at timestamptz
);

-- One row per habit per day once its reminder went out, so the dispatcher never repeats itself.
create table if not exists admin_reminder_log (
  habit_id bigint      not null references admin_habits (id) on delete cascade,
  day      date        not null,
  channel  text        not null default 'push' check (channel in ('push', 'email')),
  sent_at  timestamptz not null default now(),
  primary key (habit_id, day)
);

-- ─── Admin: team messages ────────────────────────────────────────────────────────────────────────

-- App settings kept in the database. "email_account" holds the SMTP login; its password is encrypted (secret-box.ts).
create table if not exists admin_settings (
  key        text        primary key,
  value      jsonb       not null,
  updated_at timestamptz not null default now()
);

-- People the owner can message from the admin app.
create table if not exists admin_team_members (
  id         bigint generated always as identity primary key,
  name       text        not null check (char_length(name) between 1 and 80),
  email      text        not null check (char_length(email) between 3 and 254),
  role       text        check (role is null or char_length(role) <= 80),
  created_at timestamptz not null default now()
);

create unique index if not exists admin_team_members_email_idx on admin_team_members (lower(email));

-- Every message sent, with the outcome per person. request_id stops a double click or retry sending twice.
create table if not exists admin_team_messages (
  id         bigint generated always as identity primary key,
  request_id uuid        not null unique,
  subject    text        not null,
  body       text        not null,
  critical   boolean     not null default false,
  recipients jsonb       not null, -- [{ name, email, status: pending | sent | failed }]
  created_at timestamptz not null default now()
);

create index if not exists admin_team_messages_created_idx on admin_team_messages (created_at desc);

-- ─── Admin: interview prep (HQ) ──────────────────────────────────────────────────────────────────

create table if not exists admin_prep_topics (
  id         bigint generated always as identity primary key,
  slug       text        not null unique check (slug ~ '^[a-z0-9-]{1,60}$'),
  position   integer     not null default 100,
  title      text        not null,
  tagline    text        not null default '',
  emoji      text        not null default '📘',
  color      text        not null default 'pink',
  why        text        not null default '',
  created_at timestamptz not null default now()
);

-- One lesson per level. body holds the explanation, flow chart, code, parameters and questions (prep-schemas.ts).
create table if not exists admin_prep_lessons (
  id         bigint generated always as identity primary key,
  topic_id   bigint      not null references admin_prep_topics (id) on delete cascade,
  level      text        not null check (level in ('basic', 'core', 'advanced', 'expert')),
  title      text        not null,
  minutes    integer     not null default 30,
  body       jsonb       not null,
  done_on    date,
  notes      text        not null default '',
  updated_at timestamptz not null default now(),
  unique (topic_id, level)
);

-- Spaced repetition: one row per interview question once it has been rated.
create table if not exists admin_prep_reviews (
  lesson_id   bigint      not null references admin_prep_lessons (id) on delete cascade,
  question    smallint    not null,
  box         smallint    not null default 0,
  due_on      date        not null,
  reviewed_at timestamptz not null default now(),
  primary key (lesson_id, question)
);
