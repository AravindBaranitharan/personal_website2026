"use client";

import { useCallback, useEffect, useState } from "react";
import { LEVEL_LABEL, type PrepCard, type PrepState } from "@/lib/admin/prep-plan";
import type { Toast } from "../AdminApp";
import { api } from "../api";
import { goHq } from "./HqView";
import { Rich } from "./rich";

type Rating = "again" | "hard" | "good";
const RATINGS: { id: Rating; label: string; key: string }[] = [
  { id: "again", label: "Missed it", key: "a" },
  { id: "hard", label: "Shaky", key: "s" },
  { id: "good", label: "Nailed it", key: "d" },
];

export function Drill({ mode, onPrep, toast }: { mode: "due" | "mock"; onPrep: (p: PrepState) => void; toast: (t: Omit<Toast, "id">) => void }) {
  const [queue, setQueue] = useState<PrepCard[] | null>(null);
  const [total, setTotal] = useState(0);
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [score, setScore] = useState({ good: 0, answered: 0 });
  const [missed, setMissed] = useState<string[]>([]);
  const card = queue?.[0];

  const load = useCallback(() => {
    api.prepCards(mode).then(
      (cards) => {
        setQueue(cards);
        setTotal(cards.length);
        setScore({ good: 0, answered: 0 });
        setMissed([]);
      },
      (err) => {
        setQueue([]);
        toast({ text: err instanceof Error ? err.message : "Couldn't load questions.", tone: "error" });
      },
    );
  }, [mode, toast]);
  useEffect(load, [load]);

  const rate = useCallback(
    async (rating: Rating) => {
      if (!card || busy) return;
      setBusy(true);
      try {
        onPrep(await api.ratePrepCard({ lessonId: card.lessonId, question: card.question, rating }));
        // A missed question comes back at the end of this round.
        setQueue((q) => (q ? [...q.slice(1), ...(rating === "again" ? [card] : [])] : q));
        const key = `${card.lessonId}:${card.question}`;
        // Only a first-try answer counts as nailed.
        if (rating === "again") setMissed((m) => [...m, key]);
        else setScore((s) => ({ good: s.good + (rating === "good" && !missed.includes(key) ? 1 : 0), answered: s.answered + 1 }));
        setShown(false);
      } catch (err) {
        toast({ text: err instanceof Error ? err.message : "That didn't save.", tone: "error" });
      } finally {
        setBusy(false);
      }
    },
    [card, busy, missed, onPrep, toast],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!card || e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).closest("input, textarea, select")) return;
      if (e.key === " ") {
        e.preventDefault();
        if (!e.repeat) setShown((s) => !s);
      }
      const r = shown ? RATINGS.find((x) => x.key === e.key.toLowerCase()) : null;
      if (r && !e.repeat) void rate(r.id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [card, shown, rate]);

  return (
    <div className="hq-drill">
      <button className="adm-link" onClick={() => goHq()}>
        ← Headquarters
      </button>
      <h1 className="adm-page-title">{mode === "mock" ? "Mock interview" : "Recall"}</h1>
      {queue === null ? <p className="adm-muted">Loading…</p> : null}
      {card ? (
        <>
          <div className="hq-bar" role="progressbar" aria-label="Questions answered" aria-valuemin={0} aria-valuemax={total} aria-valuenow={score.answered}>
            <i style={{ width: `${(score.answered / Math.max(1, total)) * 100}%` }} />
          </div>
          <section className="adm-card hq-card" key={`${card.lessonId}-${card.question}-${score.answered}-${queue!.length}`}>
            <p className="adm-muted hq-card__meta">
              <span>
                {card.topic} · {LEVEL_LABEL[card.level]}
              </span>
              <Clock stopped={shown} />
            </p>
            <h2>{card.q}</h2>
            {shown ? (
              <p className="hq-card__a">
                <Rich>{card.a}</Rich>
              </p>
            ) : (
              <p className="adm-muted">Answer out loud, like the interviewer is in the room. Aim for 60 to 90 seconds.</p>
            )}
            <div className="hq-card__foot">
              {shown ? (
                RATINGS.map((r) => (
                  <button key={r.id} className="adm-btn adm-btn--lg" data-rate={r.id} disabled={busy} onClick={() => rate(r.id)}>
                    {r.label} <span className="adm-kbd">{r.key.toUpperCase()}</span>
                  </button>
                ))
              ) : (
                <button className="adm-btn adm-btn--pink adm-btn--lg" onClick={() => setShown(true)}>
                  Show the answer <span className="adm-kbd">Space</span>
                </button>
              )}
            </div>
            {shown ? (
              <button className="adm-link" onClick={() => goHq(`${card.slug}/${card.level}`)}>
                Open the lesson →
              </button>
            ) : null}
          </section>
        </>
      ) : null}
      {queue && !card ? (
        <section className="adm-card hq-card">
          <h2>{total ? `Round done: ${score.good} of ${total} nailed first time.` : "Nothing due right now."}</h2>
          <p className="adm-muted">{total ? "The shaky ones come back sooner, the strong ones later." : "Finish a lesson and its questions show up here."}</p>
          <div className="hq-card__foot">
            <button className="adm-btn adm-btn--pink adm-btn--lg" onClick={() => (mode === "mock" ? load() : goHq("mock"))}>
              {mode === "mock" ? "Another round" : "Start a mock interview"}
            </button>
            <button className="adm-btn adm-btn--lg" onClick={() => goHq()}>
              Back to headquarters
            </button>
          </div>
        </section>
      ) : null}
    </div>
  );
}

function Clock({ stopped }: { stopped: boolean }) {
  const [s, setS] = useState(0);
  useEffect(() => {
    if (stopped) return;
    const t = setInterval(() => setS((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, [stopped]);
  return (
    <span className="hq-clock" data-over={s > 90 ? "" : undefined} role="timer">
      {Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")}
    </span>
  );
}
