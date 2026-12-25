"use client";

import { useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { buildPlan, daysBetween, LEVEL_LABEL, PREP_TITLE, type PrepLessonMeta, type PrepSettings, type PrepState, type PrepTopicMeta } from "@/lib/admin/prep-plan";
import type { Toast } from "../AdminApp";
import { api } from "../api";
import { COLOR_VAR } from "../ui";
import { Drill } from "./Drill";
import { Gate, PinLock } from "./PinLock";
import { TopicPage } from "./TopicPage";

export type HqProps = { prep: PrepState; onPrep: (p: PrepState) => void; toast: (t: Omit<Toast, "id">) => void };

const colorOf = (t: { color: string }) => COLOR_VAR[t.color as keyof typeof COLOR_VAR] ?? COLOR_VAR.pink;
const shortDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

// Pages inside HQ live in the hash too: #hq, #hq/drill, #hq/<topic>/<level>.
const subPath = () => window.location.hash.slice(1).split("/").slice(1).join("/");
function subscribe(cb: () => void) {
  window.addEventListener("popstate", cb);
  window.addEventListener("adm:view", cb);
  return () => {
    window.removeEventListener("popstate", cb);
    window.removeEventListener("adm:view", cb);
  };
}
export function goHq(path = "") {
  history.pushState(null, "", path ? `#hq/${path}` : "#hq");
  window.dispatchEvent(new Event("adm:view"));
  window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
}

export function HqView({ prep, locked, ...rest }: { prep: PrepState | null; locked: boolean } & Omit<HqProps, "prep">) {
  const [opening, setOpening] = useState(false);
  if (locked)
    return (
      <PinLock
        onOpen={(p) => {
          setOpening(true);
          rest.onPrep(p);
        }}
      />
    );
  if (!prep) return <p className="adm-muted">Loading…</p>;
  return (
    <div className="hq-world" data-opening={opening ? "" : undefined}>
      <Pages prep={prep} {...rest} />
      {opening ? <Gate onDone={() => setOpening(false)} /> : null}
    </div>
  );
}

function Pages({ prep, onPrep, toast }: HqProps) {
  const path = useSyncExternalStore(subscribe, subPath, () => "");
  const [slug, level] = path.split("/");
  if (slug === "drill" || slug === "mock") return <Drill key={slug} mode={slug === "mock" ? "mock" : "due"} onPrep={onPrep} toast={toast} />;
  if (slug) return <TopicPage key={slug} slug={slug} level={level} prep={prep} onPrep={onPrep} toast={toast} />;
  return <Home prep={prep} onPrep={onPrep} toast={toast} />;
}

function Home({ prep, onPrep, toast }: HqProps) {
  const lessons = prep.topics.flatMap((t) => t.lessons);
  const done = lessons.filter((l) => l.doneOn).length;
  const plan = buildPlan(prep.topics, prep.settings, prep.today);
  const today = plan[0]?.day === prep.today ? plan[0] : null;
  const where = new Map(prep.topics.flatMap((t) => t.lessons.map((l) => [l.id, { t, l }] as const)));
  const studyDays = new Set(lessons.map((l) => l.doneOn).filter((d) => d && d < prep.today)).size;
  const finish = plan.at(-1)?.day;

  const save = async (patch: Partial<PrepSettings>) => {
    try {
      onPrep(await api.savePrepPlan(patch));
    } catch (err) {
      toast({ text: err instanceof Error ? err.message : "That didn't save.", tone: "error" });
    }
  };

  const lock = () =>
    api.lockPrep().then(
      () => window.dispatchEvent(new Event("adm:prep-locked")),
      () => toast({ text: "Couldn't lock it. Try again.", tone: "error" }),
    );

  return (
    <div className="hq">
      <section className="hq-hero">
        <Title />
        <div className="hq-hero__side">
          <p className="hq-day">
            Day <b>{studyDays + (today ? 1 : 0)}</b>
            {today ? <span> of {studyDays + plan.length}</span> : null}
          </p>
          <div className="hq-bar" role="progressbar" aria-label="Lessons finished" aria-valuemin={0} aria-valuemax={lessons.length} aria-valuenow={done}>
            <i style={{ width: `${lessons.length ? (done / lessons.length) * 100 : 0}%` }} />
          </div>
          <p className="adm-muted">
            {done} of {lessons.length} lessons
            {prep.streak ? ` · ${prep.streak} day streak` : ""}
            {finish && done < lessons.length ? ` · done by ${shortDay(finish)}` : ""}
          </p>
          <button className="adm-btn hq-lockbtn" onClick={lock}>
            🔒 Lock
          </button>
        </div>
      </section>

      <div className="hq-cols">
        <section className="adm-card hq-mission" aria-labelledby="hq-mission-h">
          <h2 id="hq-mission-h">Today’s mission</h2>
          {today ? (
            <ol>
              <Mission n="Recall" done={prep.dueCards === 0} label={prep.dueCards ? `Answer ${prep.dueCards} due ${prep.dueCards === 1 ? "question" : "questions"}` : prep.reviewedToday ? "All due questions answered" : "Nothing due yet"} meta="from finished lessons" onClick={() => goHq("drill")} />
              {today.lessonIds.map((id) => {
                const { t, l } = where.get(id)!;
                return <Mission key={id} n={`${t.emoji} ${LEVEL_LABEL[l.level]}`} done={Boolean(l.doneOn)} label={l.title} meta={`${t.title} · ${l.minutes} min`} onClick={() => goHq(`${t.slug}/${l.level}`)} />;
              })}
              <Mission n="Speak" done={false} label="Answer 10 random questions out loud" meta="mock interview" onClick={() => goHq("mock")} />
            </ol>
          ) : (
            <p className="adm-muted">{lessons.length ? "Every lesson is done. Keep the answers sharp with a mock interview." : "No topics yet."}</p>
          )}
          {!today && lessons.length ? (
            <button className="adm-btn adm-btn--pink" onClick={() => goHq("mock")}>
              Start a mock interview
            </button>
          ) : null}
        </section>
        <PlanCard prep={prep} plan={plan.filter((d) => d.day > prep.today)} where={where} left={lessons.length - done} save={save} />
      </div>

      <section aria-labelledby="hq-map-h">
        <header className="adm-section__head hq-map__head">
          <h2 id="hq-map-h">Topics</h2>
          <span className="adm-muted adm-small">Open any topic, in any order</span>
        </header>
        <TopicMap prep={prep} currentId={today?.lessonIds.find((id) => !where.get(id)!.l.doneOn)} />
      </section>
    </div>
  );
}

export function Title() {
  return (
    <h1 className="hq-quote" aria-label={PREP_TITLE.join(" ")}>
      {PREP_TITLE.map((line, i) => (
        <span key={line} aria-hidden="true" style={{ animationDelay: `${i * 260}ms` }}>
          {line}
          {i === 3 ? <i className="hq-fire">🔥</i> : null}
        </span>
      ))}
    </h1>
  );
}

function Mission({ n, label, meta, done, onClick }: { n: string; label: string; meta: string; done: boolean; onClick: () => void }) {
  return (
    <li>
      <button onClick={onClick} data-done={done ? "" : undefined}>
        <i aria-hidden="true">{done ? "✓" : ""}</i>
        <span className="hq-mission__n">{n}</span>
        <b>{label}</b>
        <small>{meta}</small>
        {done ? <span className="hq-sr">done</span> : null}
      </button>
    </li>
  );
}

type Where = Map<number, { t: PrepTopicMeta; l: PrepLessonMeta }>;

function PlanCard({ prep, plan, where, left, save }: { prep: PrepState; plan: { day: string; lessonIds: number[] }[]; where: Where; left: number; save: (p: Partial<PrepSettings>) => void }) {
  const [all, setAll] = useState(false);
  const { pace, interviewOn } = prep.settings;
  const days = interviewOn ? daysBetween(prep.today, interviewOn) : null;
  const need = days !== null && days > 0 ? Math.ceil(left / days) : null;
  return (
    <section className="adm-card hq-plan" aria-labelledby="hq-plan-h">
      <h2 id="hq-plan-h">Plan</h2>
      <div className="hq-plan__set">
        <div className="adm-seg" role="radiogroup" aria-label="Pace">
          {([4, 2, 1] as const).map((p) => (
            <button key={p} role="radio" aria-checked={pace === p} onClick={() => save({ pace: p })}>
              {p === 4 ? "Topic a day" : p === 2 ? "2 lessons" : "1 lesson"}
            </button>
          ))}
        </div>
        <label className="adm-field">
          <span>Interview date (optional)</span>
          <input className="adm-input" type="date" min={prep.today} value={interviewOn ?? ""} onChange={(e) => save({ interviewOn: e.target.value || null })} />
        </label>
      </div>
      {days !== null ? (
        <p className="hq-plan__count" data-late={need !== null && need > pace ? "" : undefined}>
          {days > 0 ? `${days} ${days === 1 ? "day" : "days"} to go.` : days === 0 ? "It’s today. You’ve got this." : "That date has passed."}
          {need !== null && left > 0 ? (need > pace ? ` You need about ${need} lessons a day to finish in time.` : " This pace gets you there in time.") : ""}
        </p>
      ) : null}
      {plan.length ? (
        <ul className="hq-plan__days">
          {(all ? plan : plan.slice(0, 5)).map((d) => {
            const topics = [...new Map(d.lessonIds.map((id) => [where.get(id)!.t.id, where.get(id)!.t])).values()];
            const levels = d.lessonIds.map((id) => LEVEL_LABEL[where.get(id)!.l.level]);
            return (
              <li key={d.day}>
                <span>{shortDay(d.day)}</span>
                <button onClick={() => goHq(topics[0].slug)}>
                  {topics.map((t) => `${t.emoji} ${t.title}`).join(", ")}
                  <small>{levels.length === 4 && topics.length === 1 ? "basics to expert" : levels.join(", ").toLowerCase()}</small>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
      {plan.length > 5 ? (
        <button className="adm-link" onClick={() => setAll(!all)} aria-expanded={all}>
          {all ? "Show less" : `Show all ${plan.length} days`}
        </button>
      ) : null}
    </section>
  );
}

/** Topic cards joined by one wire. The finished part is lit and a pulse runs to where you are now. */
function TopicMap({ prep, currentId }: { prep: PrepState; currentId?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [wires, setWires] = useState<string[]>([]);
  const count = prep.topics.length;
  const measure = useCallback(() => {
    const el = box.current;
    if (!el) return;
    const cards = [...el.querySelectorAll<HTMLElement>(".hq-topic")];
    setWires(
      cards.slice(1).map((c, i) => {
        const a = cards[i];
        const y = a.offsetTop + 46;
        if (c.offsetTop === a.offsetTop) return `M${a.offsetLeft + a.offsetWidth} ${y} H${c.offsetLeft}`;
        const mid = (a.offsetTop + a.offsetHeight + c.offsetTop) / 2;
        const ax = a.offsetLeft + a.offsetWidth / 2;
        const cx = c.offsetLeft + c.offsetWidth / 2;
        return ax === cx ? `M${ax} ${a.offsetTop + a.offsetHeight} V${c.offsetTop}` : `M${ax} ${a.offsetTop + a.offsetHeight} V${mid} H${cx} V${c.offsetTop}`;
      }),
    );
  }, []);
  useLayoutEffect(() => {
    const ro = new ResizeObserver(measure);
    ro.observe(box.current!);
    return () => ro.disconnect();
  }, [measure, count]);

  const current = prep.topics.findIndex((t) => t.lessons.some((l) => l.id === currentId));
  return (
    <div className="hq-map" ref={box}>
      <svg className="hq-map__wires" aria-hidden="true">
        {wires.map((d, i) => (
          <path key={i} d={d} data-s={current < 0 || i < current - 1 ? "done" : i === current - 1 ? "now" : undefined} />
        ))}
      </svg>
      {prep.topics.map((t, i) => {
        const n = t.lessons.filter((l) => l.doneOn).length;
        return (
          <button key={t.id} className="hq-topic" data-now={i === current ? "" : undefined} data-done={n && n === t.lessons.length ? "" : undefined} style={{ "--c": colorOf(t) } as CSSProperties} onClick={() => goHq(t.slug)}>
            <span className="hq-topic__top">
              <span className="hq-topic__icon" aria-hidden="true">
                {t.emoji}
              </span>
              <span className="hq-topic__pips" role="img" aria-label={`${n} of ${t.lessons.length} lessons done`}>
                {t.lessons.map((l) => (
                  <i key={l.id} data-on={l.doneOn ? "" : undefined} />
                ))}
              </span>
            </span>
            <b>{t.title}</b>
            <small>{t.tagline}</small>
          </button>
        );
      })}
    </div>
  );
}

/** The day's lessons on the Today page. */
export function PrepCard({ prep, locked }: { prep: PrepState | null; locked: boolean }) {
  if (locked)
    return (
      <button className="hq-strip" onClick={() => goHq()}>
        <span className="hq-strip__icon" aria-hidden="true">
          🔒
        </span>
        <span className="hq-strip__text">
          <b>{PREP_TITLE.join(" ")} 🔥</b>
          <small>Locked. Enter your PIN to study.</small>
        </span>
        <span className="hq-strip__go">Enter PIN →</span>
      </button>
    );
  if (!prep?.topics.length) return null;
  const plan = buildPlan(prep.topics, prep.settings, prep.today);
  const ids = plan[0]?.day === prep.today ? plan[0].lessonIds : [];
  const items = prep.topics.flatMap((t) => t.lessons.filter((l) => ids.includes(l.id)).map((l) => ({ t, l })));
  const next = items.find((x) => !x.l.doneOn);
  return (
    <button className="hq-strip" onClick={() => goHq(next ? `${next.t.slug}/${next.l.level}` : prep.dueCards ? "drill" : "")}>
      <span className="hq-strip__icon" aria-hidden="true">
        {next?.t.emoji ?? "🔥"}
      </span>
      <span className="hq-strip__text">
        <b>{next ? `${next.t.title}: ${next.l.title}` : items.length ? "Today’s lessons are done" : "Interview prep"}</b>
        <small>
          {items.length ? `${items.filter((x) => x.l.doneOn).length} of ${items.length} lessons today` : "Every lesson finished"}
          {prep.dueCards ? ` · ${prep.dueCards} questions due` : ""}
        </small>
      </span>
      <span className="hq-strip__go">{next ? "Study now →" : "Open →"}</span>
    </button>
  );
}
