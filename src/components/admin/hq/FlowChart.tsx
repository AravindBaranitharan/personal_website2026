"use client";

import { type CSSProperties, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Flow } from "@/lib/admin/prep-plan";
import { layoutFlow } from "./flow-layout";
import { Rich } from "./rich";

const STEP_MS = 4200;

export function FlowChart({ flow }: { flow: Flow }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const last = flow.steps.length - 1;

  useLayoutEffect(() => {
    const el = box.current!;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Starts by itself the first time it's on screen, unless the visitor prefers less motion.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setPlaying(true);
        io.disconnect();
      },
      { threshold: 0.4 },
    );
    io.observe(box.current!);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => (step < last ? setStep(step + 1) : setPlaying(false)), STEP_MS);
    return () => clearTimeout(t);
  }, [playing, step, last]);

  const l = useMemo(() => (width ? layoutFlow(flow, width) : null), [flow, width]);
  const at = flow.steps[step]?.at ?? [];
  const order = new Map(at.map((id, i) => [id, i]));
  const seen = new Set(flow.steps.slice(0, step).flatMap((s) => s.at));
  const status = (id: string) => (order.has(id) ? "on" : seen.has(id) ? "seen" : undefined);

  // When the chart is wider than the screen, pan to whatever is lit.
  useEffect(() => {
    const el = box.current;
    if (!el || !l || l.width <= el.clientWidth) return;
    const lit = l.nodes.filter((n) => flow.steps[step].at.some((a) => a === n.id || a.endsWith(`>${n.id}`)));
    if (!lit.length) return;
    const mid = (Math.min(...lit.map((n) => n.x)) + Math.max(...lit.map((n) => n.x))) / 2;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ left: mid - el.clientWidth / 2, behavior: still ? "auto" : "smooth" });
  }, [step, l, flow]);

  const go = (n: number) => {
    setPlaying(false);
    setStep(Math.max(0, Math.min(last, n)));
  };

  return (
    <figure className="hq-flow">
      <div className="hq-flow__stage" ref={box} tabIndex={l && l.width > width + 1 ? 0 : undefined}>
        {l ? (
          <div className="hq-flow__canvas" style={{ width: l.width, height: l.height }}>
            <svg width={l.width} height={l.height} aria-hidden="true">
              <defs>
                {["off", "on"].map((k) => (
                  <marker key={k} id={`hq-arrow-${k}`} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                    <path d="M0 0.8 L7 4 L0 7.2 z" className={`hq-arrow-${k}`} />
                  </marker>
                ))}
              </defs>
              {l.edges.map((e) => (
                <path key={e.key} d={e.d} className="hq-edge" data-s={status(e.key)} markerEnd={`url(#hq-arrow-${status(e.key) === "on" ? "on" : "off"})`} />
              ))}
            </svg>
            {l.edges.map((e) =>
              order.has(e.key) ? (
                <i key={`${e.key}-${step}`} className="hq-packet" aria-hidden="true" style={{ offsetPath: `path("${e.d}")`, animationDelay: `${order.get(e.key)! * 220}ms` }} />
              ) : null,
            )}
            {l.nodes.map((n) => (
              <div
                key={n.id}
                className="hq-node"
                data-kind={n.kind}
                data-s={status(n.id)}
                style={{ left: n.x - l.w / 2, top: n.y - l.h / 2, width: l.w, height: l.h, "--d": `${(order.get(n.id) ?? 0) * 220}ms` } as CSSProperties}
              >
                <b>{n.label}</b>
                {n.sub ? <span>{n.sub}</span> : null}
              </div>
            ))}
            {l.edges.map((e) =>
              e.label ? (
                <span key={e.key} className="hq-edge__label" data-s={status(e.key)} style={{ left: e.spot[0], top: e.spot[1], width: e.size?.w }}>
                  {e.label}
                </span>
              ) : null,
            )}
          </div>
        ) : null}
      </div>
      <figcaption className="hq-flow__bar">
        <button className="hq-flow__play" onClick={() => (playing ? setPlaying(false) : (step === last && setStep(0), setPlaying(true)))} aria-label={playing ? "Pause" : step === last ? "Replay" : "Play"}>
          {playing ? "❚❚" : step === last ? "↻" : "▶"}
        </button>
        <p aria-live="polite">
          <Rich>{flow.steps[step]?.text ?? ""}</Rich>
        </p>
        <div className="hq-flow__steps">
          <button onClick={() => go(step - 1)} disabled={step === 0} aria-label="Previous step">
            ←
          </button>
          <span>
            {step + 1} / {last + 1}
          </span>
          <button onClick={() => go(step + 1)} disabled={step === last} aria-label="Next step">
            →
          </button>
        </div>
        <i key={`${step}-${playing}`} className="hq-flow__time" data-on={playing ? "" : undefined} style={{ animationDuration: `${STEP_MS}ms` }} aria-hidden="true" />
      </figcaption>
    </figure>
  );
}
