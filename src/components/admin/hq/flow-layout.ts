// Places a flow chart's boxes on a grid and routes the arrows between them.
// Each arrow tries several routes and keeps the one that clears boxes, labels and other arrows best.
import type { Flow } from "@/lib/admin/prep-plan";

type Pt = [number, number];
type Box = { x: number; y: number; w: number; h: number };

const MIN_CELL = 192; // narrower than this and the chart pans instead of shrinking
const CELL_H = 136;
const NODE_H = 78;
const GAP = 76;
const PAD = 26;
const RADIUS = 14;

const overlap = (a: Box, b: Box, slack = 0) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) - slack) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) - slack);

function clean(points: Pt[]): Pt[] {
  const p = points.filter((q, i) => i === 0 || Math.hypot(q[0] - points[i - 1][0], q[1] - points[i - 1][1]) > 0.5);
  return p.filter((q, i) => i === 0 || i === p.length - 1 || !((p[i - 1][0] === q[0] && q[0] === p[i + 1][0]) || (p[i - 1][1] === q[1] && q[1] === p[i + 1][1])));
}

/** Points every few pixels along the line, for collision checks and label spots. */
function sample(p: Pt[]): Pt[] {
  const out: Pt[] = [];
  for (let i = 1; i < p.length; i++) {
    const [ax, ay] = p[i - 1];
    const [bx, by] = p[i];
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 6));
    for (let k = 0; k < n; k++) out.push([ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n]);
  }
  out.push(p[p.length - 1]);
  return out;
}

function toPath(p: Pt[]): string {
  let d = `M${p[0][0]} ${p[0][1]}`;
  for (let i = 1; i < p.length - 1; i++) {
    const [x, y] = p[i];
    const before = Math.hypot(x - p[i - 1][0], y - p[i - 1][1]);
    const after = Math.hypot(p[i + 1][0] - x, p[i + 1][1] - y);
    const r = Math.min(RADIUS, before / 2, after / 2);
    const from: Pt = [x + ((p[i - 1][0] - x) / before) * r, y + ((p[i - 1][1] - y) / before) * r];
    const to: Pt = [x + ((p[i + 1][0] - x) / after) * r, y + ((p[i + 1][1] - y) / after) * r];
    d += ` L${from[0]} ${from[1]} Q${x} ${y} ${to[0]} ${to[1]}`;
  }
  const end = p[p.length - 1];
  return `${d} L${end[0]} ${end[1]}`;
}

function wrap(text: string, max: number): { w: number; h: number } {
  const width = (s: string) => s.length * 6 + 12;
  if (width(text) <= max || !text.includes(" ")) return { w: width(text), h: 18 };
  let lines = 1;
  let line = "";
  let widest = 0;
  for (const word of text.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (width(next) > max && line) {
      widest = Math.max(widest, width(line));
      lines++;
      line = word;
    } else line = next;
  }
  return { w: Math.max(widest, width(line)), h: lines * 14 + 4 };
}

export function layoutFlow(flow: Flow, available: number) {
  const cols = [...new Set(flow.nodes.map((n) => n.col))].sort((a, b) => a - b);
  const rows = [...new Set(flow.nodes.map((n) => n.row))].sort((a, b) => a - b);
  const cell = Math.max(MIN_CELL, available / cols.length);
  const w = Math.min(172, cell - GAP);
  const width = cell * cols.length;
  const height = rows.length * CELL_H + PAD * 2;
  const nodes = flow.nodes.map((n) => {
    const col = cols.indexOf(n.col);
    const row = rows.indexOf(n.row);
    return { ...n, col, row, x: (col + 0.5) * cell, y: PAD + (row + 0.5) * CELL_H };
  });
  const boxes: Box[] = nodes.map((n) => ({ x: n.x - w / 2, y: n.y - NODE_H / 2, w, h: NODE_H }));
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const lanes = Array.from({ length: rows.length + 1 }, (_, i) => (i === 0 ? PAD + (CELL_H - NODE_H) / 2 - 28 : i === rows.length ? height - PAD - (CELL_H - NODE_H) / 2 + 28 : PAD + i * CELL_H));
  const labelMax = cell - w - 4;

  const usedPoints: Pt[] = [];
  const usedLabels: Box[] = [];

  const route = (from: string, to: string, label?: string) => {
    const a = byId.get(from)!;
    const b = byId.get(to)!;
    const hw = w / 2;
    const hh = NODE_H / 2;
    const sx = Math.sign(b.x - a.x);
    const sy = Math.sign(b.y - a.y);
    const options: Pt[][] = [];
    if (sy === 0) options.push([[a.x + sx * hw, a.y], [b.x - sx * hw, b.y]]);
    // The offset ones leave room for an arrow going the other way.
    if (sx === 0) for (const o of [0, -w * 0.25, w * 0.25]) options.push([[a.x + o, a.y + sy * hh], [b.x + o, b.y - sy * hh]]);
    if (sx && sy) {
      // One bend either way, or a step halfway.
      options.push([[a.x + sx * hw, a.y], [b.x, a.y], [b.x, b.y - sy * hh]]);
      options.push([[a.x, a.y + sy * hh], [a.x, b.y], [b.x - sx * hw, b.y]]);
      for (const m of [a.x + (sx * cell) / 2, b.x - (sx * cell) / 2]) options.push([[a.x + sx * hw, a.y], [m, a.y], [m, b.y], [b.x - sx * hw, b.y]]);
    }
    const off = (sx || 1) * w * 0.22;
    for (const y of lanes) {
      const outA = Math.sign(y - a.y);
      const outB = Math.sign(y - b.y);
      for (const [oa, ob] of [[off, -off], [-off, off], [0, 0]]) options.push([[a.x + oa, a.y + outA * hh], [a.x + oa, y], [b.x + ob, y], [b.x + ob, b.y + outB * hh]]);
      for (const s of [1, -1]) {
        const m = a.x + (s * cell) / 2;
        options.push([[a.x + s * hw, a.y], [m, a.y], [m, y], [b.x, y], [b.x, b.y + outB * hh]]);
        const k = b.x + (s * cell) / 2;
        options.push([[a.x, a.y + outA * hh], [a.x, y], [k, y], [k, b.y], [b.x + s * hw, b.y]]);
      }
    }
    if (sx === 0) for (const s of [1, -1]) options.push([[a.x + s * hw, a.y], [a.x + (s * cell) / 2 - s * 10, a.y], [a.x + (s * cell) / 2 - s * 10, b.y], [b.x + s * hw, b.y]]);

    const size = label ? wrap(label, Math.max(54, labelMax)) : null;
    let best: { score: number; points: Pt[]; samples: Pt[]; spot: Pt; box: Box | null } | null = null;
    for (const option of options) {
      const points = clean(option);
      if (points.some(([x, y]) => x < 4 || x > width - 4 || y < 4 || y > height - 4)) continue;
      const samples = sample(points);
      const inner = samples.slice(1, -1);
      let score = samples.length * 0.6 + (points.length - 2) * 9;
      for (const [x, y] of inner) {
        if (boxes.some((o) => x > o.x + 1 && x < o.x + o.w - 1 && y > o.y + 1 && y < o.y + o.h - 1)) score += 400;
        if (usedPoints.some((u) => Math.abs(u[0] - x) < 7 && Math.abs(u[1] - y) < 7)) score += 5;
        if (usedLabels.some((o) => x > o.x && x < o.x + o.w && y > o.y && y < o.y + o.h)) score += 14;
      }
      let spot = samples[Math.floor(samples.length / 2)];
      let box: Box | null = null;
      if (size) {
        let worst = Infinity;
        for (const t of [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74, 0.18, 0.82]) {
          const [x, y] = samples[Math.floor((samples.length - 1) * t)];
          const at = { x: x - size.w / 2, y: y - size.h / 2, ...size };
          const cost =
            boxes.reduce((s, o) => s + overlap(at, o, 1), 0) * 2 +
            usedLabels.reduce((s, o) => s + overlap(at, o), 0) * 3 +
            usedPoints.filter(([ux, uy]) => ux > at.x && ux < at.x + at.w && uy > at.y && uy < at.y + at.h).length * 8 +
            (at.x < 0 || at.x + at.w > width ? 2000 : 0) +
            Math.abs(t - 0.5) * 10;
          if (cost < worst) {
            worst = cost;
            spot = [x, y];
            box = at;
          }
        }
        score += Math.min(worst, 1500) * 0.5;
      }
      if (!best || score < best.score) best = { score, points, samples, spot, box };
    }
    usedPoints.push(...best!.samples.slice(2, -2));
    if (best!.box) usedLabels.push(best!.box);
    return { d: toPath(best!.points), spot: best!.spot, size };
  };

  // Short, straight arrows first: they have the fewest choices.
  const reach = (e: { from: string; to: string }) => Math.abs(byId.get(e.from)!.x - byId.get(e.to)!.x) / cell + Math.abs(byId.get(e.from)!.y - byId.get(e.to)!.y) / CELL_H + (byId.get(e.to)!.x < byId.get(e.from)!.x ? 1 : 0);
  const routed = new Map([...flow.edges].sort((p, q) => reach(p) - reach(q)).map((e) => [`${e.from}>${e.to}`, route(e.from, e.to, e.label)]));
  const edges = flow.edges.map((e) => ({ ...e, key: `${e.from}>${e.to}`, ...routed.get(`${e.from}>${e.to}`)! }));
  return { width, height, w, h: NODE_H, nodes, edges };
}
