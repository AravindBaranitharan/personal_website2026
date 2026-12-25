"use client";

import { type CSSProperties, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Flow } from "@/lib/admin/prep-plan";
import { Rich } from "./rich";

type Pt = { x: number; y: number };
type Curve = { d: string; mid: Pt };

const bez = (a: Pt, b: Pt, c: Pt, d: Pt): Curve => ({
  d: `M${a.x} ${a.y} C${b.x} ${b.y} ${c.x} ${c.y} ${d.x} ${d.y}`,
  mid: { x: (a.x + 3 * b.x + 3 * c.x + d.x) / 8, y: (a.y + 3 * b.y + 3 * c.y + d.y) / 8 },
});

const PAD = 34; // room for loops that arc around the outside

/** Places the grid and draws the arrows. Left to right when there's room, top to bottom on narrow screens. */
function layout(flow: Flow, width: number) {
  const cols = [...new Set(flow.nodes.map((n) => n.col))].sort((a, b) => a - b);
  const rows = [...new Set(flow.nodes.map((n) => n.row))].sort((a, b) => a - b);
  const wide = width / cols.length >= 176;
  // "main" runs along the flow, "cross" across it.
  const cellMain = wide ? width / cols.length : 128;
  const cellCross = wide ? 132 : (width - PAD * 2) / rows.length;
  const w = wide ? Math.min(184, cellMain - 72) : Math.min(210, cellCross - 12);
  const h = wide ? 76 : 74;
  const half = { main: (wide ? w : h) / 2, cross: (wide ? h : w) / 2 };
  const pos = new Map(
    flow.nodes.map((n) => {
      const main = (cols.indexOf(n.col) + 0.5) * cellMain;
      const cross = (rows.indexOf(n.row) + 0.5) * cellCross + PAD;
      return [n.id, { main, cross, col: cols.indexOf(n.col), row: rows.indexOf(n.row) }];
    }),
  );
  const pt = (main: number, cross: number): Pt => (wide ? { x: main, y: cross } : { x: cross, y: main });
  const taken = new Set([...pos.values()].map((p) => `${p.col},${p.row}`));
  const both = new Set(flow.edges.map((e) => `${e.from}>${e.to}`));

  const edges = flow.edges.map((e) => {
    const a = pos.get(e.from)!;
    const b = pos.get(e.to)!;
    const dir = Math.sign(b.col - a.col);
    let curve: Curve;
    const between = Array.from({ length: Math.max(0, Math.abs(b.col - a.col) - 1) }, (_, i) => Math.min(a.col, b.col) + 1 + i).some((c) => taken.has(`${c},${a.row}`));
    if (a.row === b.row && (between || dir < 0)) {
      // Loop or skip: arc around the outside, over the first row and under the others.
      const side = a.row === 0 ? -1 : 1;
      const from = a.cross + side * half.cross;
      const out = from + side * (PAD + 6);
      const shift = dir * half.main * 0.35;
      curve = bez(pt(a.main + shift, from), pt(a.main + shift, out), pt(b.main - shift, out), pt(b.main - shift, from));
    } else if (dir === 0) {
      const side = Math.sign(b.cross - a.cross);
      const lane = both.has(`${e.to}>${e.from}`) ? side * 14 : 0;
      const s = a.cross + side * half.cross;
      const t = b.cross - side * half.cross;
      curve = bez(pt(a.main + lane, s), pt(a.main + lane, (s + t) / 2), pt(b.main + lane, (s + t) / 2), pt(b.main + lane, t));
    } else if (dir > 0) {
      const s = a.main + half.main;
      const t = b.main - half.main;
      const m = (s + t) / 2;
      curve = bez(pt(s, a.cross), pt(m, a.cross), pt(m, b.cross), pt(t, b.cross));
    } else {
      // Back to an earlier column on another row: leave from the near side, arrive from above or below.
      const side = Math.sign(a.cross - b.cross);
      curve = bez(pt(a.main - half.main, a.cross), pt(b.main, a.cross), pt(b.main, a.cross), pt(b.main, b.cross + side * half.cross));
    }
    return { ...e, key: `${e.from}>${e.to}`, ...curve };
  });
  const main = cols.length * cellMain;
  const cross = rows.length * cellCross + PAD * 2;
  return { wide, w, h, gap: wide ? cellMain - w : 999, height: wide ? cross : main, nodes: flow.nodes.map((n) => ({ ...n, ...pt(pos.get(n.id)!.main, pos.get(n.id)!.cross) })), edges };
}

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

  const l = useMemo(() => (width ? layout(flow, width) : null), [flow, width]);
  const at = flow.steps[step]?.at ?? [];
  const order = new Map(at.map((id, i) => [id, i]));
  const seen = new Set(flow.steps.slice(0, step).flatMap((s) => s.at));
  const status = (id: string) => (order.has(id) ? "on" : seen.has(id) ? "seen" : undefined);
  const go = (n: number) => {
    setPlaying(false);
    setStep(Math.max(0, Math.min(last, n)));
  };

  return (
    <figure className="hq-flow">
      <div className="hq-flow__stage" ref={box} style={{ height: l?.height ?? 320 }}>
        {l ? (
          <>
            <svg width={width} height={l.height} aria-hidden="true">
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
                <span key={e.key} className="hq-edge__label" data-s={status(e.key)} style={{ left: e.mid.x, top: e.mid.y, maxWidth: Math.max(58, Math.min(120, l.gap - 6)) }}>
                  {e.label}
                </span>
              ) : null,
            )}
          </>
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
