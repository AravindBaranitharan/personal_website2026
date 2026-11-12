import { Badge, DiagramFrame, Label, Meta, Title } from "./DiagramParts";

/** A tool, from contract to result: what the model reads, how a call is run, and what comes back. 1200×720. */

const contract: { k: string; v: string; pink?: boolean }[] = [
  { k: "name", v: "search_orders" },
  { k: "does", v: "Find orders by customer email or id." },
  { k: "", v: "Newest first, at most 20 per page." },
  { k: "input", v: "email? · order_id? · cursor?" },
  { k: "returns", v: "id · status · total · next_cursor" },
  { k: "on error", v: "\"No customer with that email.", pink: true },
  { k: "", v: " Try order_id instead.\"", pink: true },
  { k: "hints", v: "read-only · idempotent" },
];

const runtime = [
  { x: 40, n: "04", title: "validate", meta: ["schema · auth", "rate limits"], box: "fill-lilac", head: "fill-ink", sub: "fill-ink-2", dark: false },
  { x: 330, n: "05", title: "gate", meta: ["read-only: run", "destructive: ask"], box: "fill-paper stroke-ink", head: "fill-ink", sub: "fill-ink-muted", dark: false },
  { x: 620, n: "06", title: "execute", meta: ["sandbox · timeout", "idempotency key"], box: "fill-night", head: "fill-on-night", sub: "fill-on-night-muted", dark: true },
  { x: 910, n: "07", title: "shape result", meta: ["trim · paginate", "errors that teach"], box: "fill-pink", head: "fill-on-pink", sub: "fill-on-pink", dark: false },
];

export function ToolCallDiagram({ caption }: { caption: string }) {
  return (
    <DiagramFrame
      id="tool"
      width={1200}
      height={720}
      title="Anatomy of a tool call"
      caption={caption}
      figcaption="Fig. 1 · A tool's contract, how a call runs, and what goes back to the model. Numbers match the walkthrough below."
    >
      <g className="fill-none stroke-ink" strokeWidth="1.75">
        <path d="M338 130H282" markerEnd="url(#tool-arrow)" />
        <path d="M800 170H858" markerEnd="url(#tool-arrow)" />
        <path d="M160 220V398" markerEnd="url(#tool-arrow)" />
        <path d="M290 485H328" markerEnd="url(#tool-arrow)" />
        <path d="M580 485H618" markerEnd="url(#tool-arrow)" />
        <path d="M870 485H908" markerEnd="url(#tool-arrow)" />
      </g>
      <path d="M1035 572V640H20V130H38" className="fill-none stroke-pink-ink" strokeWidth="2" strokeDasharray="7 6" markerEnd="url(#tool-arrow-pink)" />

      <Label x={310} y={118}>reads</Label>
      <Label x={829} y={158}>serve</Label>
      <Label x={172} y={316} anchor="start">tool call</Label>
      <text x={600} y={664} textAnchor="middle" className="font-mono uppercase fill-pink-ink" fontSize="10.5" letterSpacing="0.6">
        result goes back into context · treat it as data, never as instructions
      </text>

      {/* 01 Model */}
      <rect x="40" y="40" width="240" height="180" rx="20" className="fill-pink" />
      <Badge x={66} y={66} n="01" />
      <Title x={60} y={124} className="fill-on-pink">model</Title>
      <Meta x={60} y={154} className="fill-on-pink">sees names, descriptions,</Meta>
      <Meta x={60} y={174} className="fill-on-pink">schemas and results</Meta>
      <Meta x={60} y={194} className="fill-on-pink">nothing else</Meta>

      {/* 02 Contract */}
      <rect x="340" y="40" width="460" height="290" rx="20" className="fill-paper stroke-ink" strokeWidth="1.5" />
      <Badge x={366} y={66} n="02" />
      <Title x={394} y={74}>the contract</Title>
      {contract.map((row, i) => (
        <g key={i}>
          <text x={366} y={112 + i * 26} className="font-mono uppercase fill-ink-muted" fontSize="10.5" letterSpacing="0.6">
            {row.k}
          </text>
          <text x={450} y={112 + i * 26} className={`font-mono ${row.pink ? "fill-pink-ink" : "fill-ink"}`} fontSize="12.5">
            {row.v}
          </text>
        </g>
      ))}

      {/* 03 MCP server */}
      <rect x="860" y="40" width="300" height="290" rx="20" className="fill-night" />
      <Badge x={886} y={66} n="03" dark />
      <Title x={914} y={74} className="fill-on-night">MCP server</Title>
      <Meta x={886} y={106} className="fill-on-night-muted">write once, use from any client</Meta>
      {["your agent", "Cursor", "Copilot", "Claude"].map((c, i) => (
        <g key={c}>
          <rect x={886 + (i % 2) * 130} y={128 + Math.floor(i / 2) * 52} width="118" height="38" rx="19" className="fill-none stroke-on-night-muted" strokeWidth="1.25" />
          <text x={945 + (i % 2) * 130} y={152 + Math.floor(i / 2) * 52} textAnchor="middle" className="font-mono uppercase fill-on-night" fontSize="11" letterSpacing="0.6">
            {c}
          </text>
        </g>
      ))}
      <Meta x={886} y={268} className="fill-on-night-muted">tools · resources · prompts</Meta>
      <Meta x={886} y={290} className="fill-on-night-muted">auth + scopes per client</Meta>

      {/* 04–07 Runtime */}
      {runtime.map((r) => (
        <g key={r.n}>
          <rect x={r.x} y="400" width="250" height="170" rx="20" className={r.box} strokeWidth="1.5" />
          <Badge x={r.x + 26} y={426} n={r.n} dark={r.dark} />
          <Title x={r.x + 54} y={434} className={r.head}>{r.title}</Title>
          <Meta x={r.x + 22} y={490} className={r.sub}>{r.meta[0]}</Meta>
          <Meta x={r.x + 22} y={514} className={r.sub}>{r.meta[1]}</Meta>
        </g>
      ))}
    </DiagramFrame>
  );
}
