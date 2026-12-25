"use client";

import { type CSSProperties, useEffect, useRef, useState } from "react";
import { LEVEL_LABEL, type PrepBody, type PrepLesson, type PrepState, type PrepTopic } from "@/lib/admin/prep-plan";
import type { Toast } from "../AdminApp";
import { api } from "../api";
import { Burst, COLOR_VAR } from "../ui";
import { FlowChart } from "./FlowChart";
import { goHq } from "./HqView";
import { Python, Rich } from "./rich";

type Props = { slug: string; level?: string; prep: PrepState; onPrep: (p: PrepState) => void; toast: (t: Omit<Toast, "id">) => void };

export function TopicPage({ slug, level, prep, onPrep, toast }: Props) {
  const [topic, setTopic] = useState<PrepTopic | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    api.prepTopic(slug).then(
      (t) => live && setTopic(t),
      (err) => live && setError(err instanceof Error ? err.message : "Couldn't load this topic."),
    );
    return () => {
      live = false;
    };
  }, [slug]);

  const back = (
    <button className="adm-link" onClick={() => goHq()}>
      ← Headquarters
    </button>
  );
  if (error)
    return (
      <div>
        {back}
        <p className="adm-error">{error}</p>
      </div>
    );
  if (!topic) return <p className="adm-muted">Loading…</p>;

  // Progress comes from the shared prep state, so it stays right after marking a lesson.
  const meta = prep.topics.find((t) => t.slug === slug);
  const doneOf = (id: number) => meta?.lessons.find((l) => l.id === id)?.doneOn ?? null;
  const lesson = topic.lessons.find((l) => l.level === level) ?? topic.lessons.find((l) => !doneOf(l.id)) ?? topic.lessons[0];
  const all = prep.topics.flatMap((t) => t.lessons.map((l) => ({ t, l })));
  const next = all[all.findIndex((x) => x.l.id === lesson?.id) + 1];

  return (
    <article className="hq-page" style={{ "--c": COLOR_VAR[topic.color as keyof typeof COLOR_VAR] ?? COLOR_VAR.pink } as CSSProperties}>
      {back}
      <header className="hq-page__head">
        <span className="hq-topic__icon" aria-hidden="true">
          {topic.emoji}
        </span>
        <div>
          <h1 className="adm-page-title">{topic.title}</h1>
          <p className="adm-muted">{topic.why || topic.tagline}</p>
        </div>
      </header>
      <nav className="hq-levels" aria-label="Lessons">
        {topic.lessons.map((l) => (
          <button key={l.id} aria-current={l.id === lesson?.id ? "page" : undefined} onClick={() => goHq(`${slug}/${l.level}`)}>
            <span>
              {doneOf(l.id) ? "✓ " : ""}
              {LEVEL_LABEL[l.level]}
            </span>
            <small>{l.title}</small>
          </button>
        ))}
      </nav>
      {lesson ? (
        <Lesson
          key={lesson.id}
          lesson={lesson}
          doneOn={doneOf(lesson.id)}
          onPrep={onPrep}
          toast={toast}
          onNotes={(notes) => setTopic({ ...topic, lessons: topic.lessons.map((l) => (l.id === lesson.id ? { ...l, notes } : l)) })}
          next={next ? { label: next.t.slug === slug ? next.l.title : `${next.t.title}: ${next.l.title}`, go: () => goHq(`${next.t.slug}/${next.l.level}`) } : null}
        />
      ) : (
        <p className="adm-muted">This topic has no lessons yet.</p>
      )}
    </article>
  );
}

type LessonProps = { lesson: PrepLesson; doneOn: string | null; onNotes: (n: string) => void; next: { label: string; go: () => void } | null } & Pick<Props, "onPrep" | "toast">;

function Lesson({ lesson, doneOn, onPrep, toast, onNotes, next }: LessonProps) {
  const { body: b } = lesson;
  const [busy, setBusy] = useState(false);
  const [burst, setBurst] = useState(0);

  const mark = async (done: boolean) => {
    setBusy(true);
    try {
      onPrep(await api.updatePrepLesson(lesson.id, { done }));
      if (done) {
        setBurst((n) => n + 1);
        toast({ text: `Done. ${b.questions.length} questions added to your drill.`, tone: "win" });
      }
    } catch (err) {
      toast({ text: err instanceof Error ? err.message : "That didn't save.", tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="hq-lesson">
      <header className="hq-lesson__head">
        <h2>{lesson.title}</h2>
        <p className="hq-hook">
          <Rich>{b.hook}</Rich>
        </p>
      </header>

      {b.flow ? <FlowChart flow={b.flow} /> : null}

      <div className="hq-split">
        <section className="hq-prose" aria-label="Explanation">
          {b.explain.map((p, i) => (
            <p key={i}>
              <Rich>{p}</Rich>
            </p>
          ))}
          {b.pitfalls.length ? (
            <div className="hq-pit">
              <h3>Don’t get caught out</h3>
              <ul>
                {b.pitfalls.map((p, i) => (
                  <li key={i}>
                    <Rich>{p}</Rich>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>
        <div className="hq-side">
          {b.code ? <Code code={b.code} toast={toast} /> : null}
          {b.params.length ? (
            <section className="hq-params" aria-labelledby={`hq-params-${lesson.id}`}>
              <h3 id={`hq-params-${lesson.id}`}>Parameters</h3>
              <dl>
                {b.params.map((p) => (
                  <div key={p.name}>
                    <dt>
                      <code>{p.name}</code>
                      <span>{p.typical}</span>
                    </dt>
                    <dd>
                      <Rich>{p.effect}</Rich>
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ) : null}
        </div>
      </div>

      <section aria-labelledby={`hq-q-${lesson.id}`}>
        <h3 id={`hq-q-${lesson.id}`} className="hq-h3">
          Interview questions
        </h3>
        <p className="adm-muted hq-q__hint">Say your answer out loud first, then open it.</p>
        <div className="hq-qs">
          {b.questions.map((q, i) => (
            <details key={i} className="hq-q">
              <summary>{q.q}</summary>
              <p>
                <Rich>{q.a}</Rich>
              </p>
            </details>
          ))}
        </div>
      </section>

      <Notes lesson={lesson} onNotes={onNotes} onPrep={onPrep} toast={toast} />

      {b.sources.length ? (
        <p className="adm-muted adm-small hq-sources">
          Read more:{" "}
          {b.sources.map((s, i) => (
            <span key={s.url}>
              {i ? ", " : ""}
              <a href={s.url} target="_blank" rel="noreferrer">
                {s.title}
              </a>
            </span>
          ))}
        </p>
      ) : null}

      <footer className="hq-done">
        <span className="hq-done__btn">
          <button className={doneOn ? "adm-btn adm-btn--lg" : "adm-btn adm-btn--pink adm-btn--lg"} disabled={busy} onClick={() => mark(!doneOn)}>
            {doneOn ? "✓ Done. Undo?" : "I can explain this"}
          </button>
          {burst ? <Burst key={burst} color="var(--adm-lime)" /> : null}
        </span>
        {next ? (
          <button className="adm-link" onClick={next.go}>
            Next: {next.label} →
          </button>
        ) : null}
      </footer>
    </div>
  );
}

function Code({ code, toast }: { code: NonNullable<PrepBody["code"]> } & Pick<Props, "toast">) {
  const copy = () =>
    navigator.clipboard.writeText(code.source).then(
      () => toast({ text: "Code copied." }),
      () => toast({ text: "Couldn't copy.", tone: "error" }),
    );
  return (
    <section className="hq-code" aria-label={`Code: ${code.title}`}>
      <header>
        <b>{code.title}</b>
        <button className="adm-link" onClick={copy}>
          Copy
        </button>
      </header>
      {code.install.length ? <p className="hq-code__pip">pip install {code.install.join(" ")}</p> : null}
      <pre tabIndex={0}>
        <Python source={code.source.trimEnd()} />
      </pre>
      {code.output ? (
        <div className="hq-code__out">
          <span>Output</span>
          <pre tabIndex={0}>{code.output.trimEnd()}</pre>
        </div>
      ) : null}
      {code.note ? <p className="hq-code__note">{code.note}</p> : null}
    </section>
  );
}

function Notes({ lesson, onNotes, onPrep, toast }: { lesson: PrepLesson; onNotes: (n: string) => void } & Pick<Props, "onPrep" | "toast">) {
  const [text, setText] = useState(lesson.notes);
  const [status, setStatus] = useState<"idle" | "saving" | "saved">("idle");
  const saved = useRef(lesson.notes);
  const save = async () => {
    if (text === saved.current) return;
    setStatus("saving");
    try {
      onPrep(await api.updatePrepLesson(lesson.id, { notes: text }));
      saved.current = text;
      onNotes(text);
      setStatus("saved");
    } catch (err) {
      setStatus("idle");
      toast({ text: err instanceof Error ? err.message : "Your notes didn't save.", tone: "error" });
    }
  };
  return (
    <label className="adm-field hq-notes">
      <span>
        My notes {status === "saving" ? "· saving…" : status === "saved" && text === lesson.notes ? "· saved" : ""}
      </span>
      <textarea className="adm-input" rows={4} maxLength={8000} value={text} onChange={(e) => setText(e.target.value)} onBlur={save} placeholder="Explain it in your own words. Saves when you click away." />
    </label>
  );
}
