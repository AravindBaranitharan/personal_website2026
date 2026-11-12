import { Badge, DiagramFrame, Label, Meta, Title } from "./DiagramParts";

/** Context engineering: many sources → four operations → one budgeted window. 1200×720. */

const sources = [
  { title: "instructions", meta: "stable · cache it" },
  { title: "tool definitions", meta: "only tools for this step" },
  { title: "memory", meta: "ranked, budgeted" },
  { title: "retrieved docs", meta: "top-k, re-ranked" },
  { title: "history", meta: "summarise old turns" },
  { title: "tool results", meta: "trimmed at the source" },
];

const ops = [
  { title: "select", meta: ["what does this step", "actually need?"] },
  { title: "compress", meta: ["summaries, ids, diffs", "instead of raw dumps"] },
  { title: "order", meta: ["stable prefix first,", "the ask last"] },
  { title: "isolate", meta: ["sub-agents get clean", "windows, return notes"] },
];

const segments = [
  { label: "system + rules", h: 56, box: "fill-night", text: "fill-on-night" },
  { label: "tools", h: 44, box: "fill-night", text: "fill-on-night" },
  { label: "task + plan", h: 56, box: "fill-pink", text: "fill-on-pink" },
  { label: "retrieved + memory", h: 88, box: "fill-paper", text: "fill-ink" },
  { label: "recent turns", h: 76, box: "fill-paper", text: "fill-ink" },
  { label: "latest result", h: 48, box: "fill-paper", text: "fill-ink" },
  { label: "headroom", h: 84, box: "fill-none stroke-ink", text: "fill-ink-muted" },
];

// Stack the window's sections top to bottom with a 6px gap.
const placed = segments.map((s, i) => ({
  ...s,
  y: 104 + segments.slice(0, i).reduce((sum, prev) => sum + prev.h + 6, 0),
}));

export function ContextDiagram({ caption }: { caption: string }) {
  return (
    <DiagramFrame
      id="ctx"
      width={1200}
      height={720}
      title="Context engineering pipeline"
      caption={caption}
      figcaption="Fig. 1 · Everything the agent could see, cut down to what it should see. Numbers match the walkthrough below."
    >
      <g className="fill-none stroke-ink" strokeWidth="1.75">
        <path d="M340 340H418" markerEnd="url(#ctx-arrow)" />
        <path d="M760 340H838" markerEnd="url(#ctx-arrow)" />
      </g>
      <Label x={379} y={328}>all of it</Label>
      <Label x={799} y={328}>this turn</Label>

      {/* 01 Sources */}
      <rect x="40" y="40" width="300" height="600" rx="20" className="fill-paper stroke-ink" strokeWidth="1.5" />
      <Badge x={66} y={66} n="01" />
      <Title x={94} y={74}>sources</Title>
      {sources.map((s, i) => {
        const top = 98 + i * 88;
        return (
          <g key={s.title}>
            <rect x="60" y={top} width="260" height="76" rx="12" className="fill-band" />
            <text x={78} y={top + 32} className="font-sans fill-ink" fontSize="18" fontWeight="600" letterSpacing="-0.4">
              {s.title}
            </text>
            <Meta x={78} y={top + 56}>{s.meta}</Meta>
          </g>
        );
      })}

      {/* 02 Operations */}
      <rect x="420" y="40" width="340" height="600" rx="20" className="fill-night" />
      <Badge x={446} y={66} n="02" dark />
      <Title x={474} y={74} className="fill-on-night">engineer</Title>
      {ops.map((o, i) => {
        const top = 104 + i * 132;
        return (
          <g key={o.title}>
            <rect x="446" y={top} width="288" height="116" rx="14" className="fill-none stroke-on-night-muted" strokeWidth="1.25" />
            <text x={466} y={top + 38} className="font-sans fill-on-night" fontSize="22" fontWeight="700" letterSpacing="-0.5">
              {o.title}
            </text>
            <Meta x={466} y={top + 68} className="fill-on-night-muted">{o.meta[0]}</Meta>
            <Meta x={466} y={top + 90} className="fill-on-night-muted">{o.meta[1]}</Meta>
          </g>
        );
      })}

      {/* 03 Window */}
      <rect x="840" y="40" width="320" height="600" rx="20" className="fill-lilac" />
      <Badge x={866} y={66} n="03" />
      <Title x={894} y={74}>context window</Title>
      {placed.map((s) => (
        <g key={s.label}>
          <rect x="864" y={s.y} width="272" height={s.h} rx="8" className={s.box} strokeWidth="1.25" strokeDasharray={s.label === "headroom" ? "5 5" : undefined} />
          <text x={880} y={s.y + s.h / 2 + 4} className={`font-mono uppercase ${s.text}`} fontSize="11" letterSpacing="0.6">
            {s.label}
          </text>
        </g>
      ))}
      <text x={1000} y={672} textAnchor="middle" className="font-mono uppercase fill-pink-ink" fontSize="10.5" letterSpacing="0.6">
        stable on top · freshest last · room to think
      </text>
    </DiagramFrame>
  );
}
