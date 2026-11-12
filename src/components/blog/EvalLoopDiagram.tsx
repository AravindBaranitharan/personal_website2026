import { Badge, DiagramFrame, Label, Meta, Title } from "./DiagramParts";

/** The agent evaluation loop: tasks → harness → graders → scorecard → release gate → production → back to tasks. 1200×700. */
export function EvalLoopDiagram({ caption }: { caption: string }) {
  return (
    <DiagramFrame
      id="eval"
      width={1200}
      height={700}
      title="Agent evaluation loop"
      caption={caption}
      figcaption="Fig. 1 · The evaluation loop. Numbers match the walkthrough below."
    >
      <g className="fill-none stroke-ink" strokeWidth="1.75">
        <path d="M300 140H378" markerEnd="url(#eval-arrow)" />
        <path d="M760 140H838" markerEnd="url(#eval-arrow)" />
        <path d="M1000 240V398" markerEnd="url(#eval-arrow)" />
        <path d="M840 510H762" markerEnd="url(#eval-arrow)" />
        <path d="M440 510H362" markerEnd="url(#eval-arrow)" />
      </g>
      <path d="M170 400V242" className="fill-none stroke-pink-ink" strokeWidth="2" strokeDasharray="7 6" markerEnd="url(#eval-arrow-pink)" />

      <Label x={339} y={128}>tasks</Label>
      <Label x={799} y={128}>traces</Label>
      <Label x={1012} y={324} anchor="start">score</Label>
      <Label x={801} y={498}>compare</Label>
      <Label x={401} y={498}>ship</Label>
      <text x={182} y={316} className="font-mono uppercase fill-pink-ink" fontSize="10.5" letterSpacing="0.6">
        failures become
      </text>
      <text x={182} y={332} className="font-mono uppercase fill-pink-ink" fontSize="10.5" letterSpacing="0.6">
        new tasks
      </text>

      {/* 01 Task set */}
      <rect x="40" y="40" width="260" height="200" rx="20" className="fill-pink" />
      <Badge x={66} y={66} n="01" />
      <Title x={94} y={74} className="fill-on-pink">task set</Title>
      <Meta x={60} y={128} className="fill-on-pink">real tasks from traces</Meta>
      <Meta x={60} y={150} className="fill-on-pink">edge cases + past bugs</Meta>
      <Meta x={60} y={172} className="fill-on-pink">checkable end state</Meta>
      <Meta x={60} y={194} className="fill-on-pink">versioned, frozen</Meta>

      {/* 02 Harness */}
      <rect x="380" y="40" width="380" height="200" rx="20" className="fill-night" />
      <Badge x={406} y={66} n="02" dark />
      <Title x={434} y={74} className="fill-on-night">harness</Title>
      <Meta x={406} y={106} className="fill-on-night-muted">same tools, fresh sandbox, every run</Meta>
      {[
        { x: 406, label: "run k", sub: "times" },
        { x: 522, label: "pin", sub: "model · tools" },
        { x: 638, label: "record", sub: "full trace" },
      ].map((c) => (
        <g key={c.label}>
          <rect x={c.x} y="124" width="104" height="92" rx="12" className="fill-none stroke-on-night-muted" strokeWidth="1.25" />
          <text x={c.x + 52} y={168} textAnchor="middle" className="font-sans fill-on-night" fontSize="18" fontWeight="600" letterSpacing="-0.4">
            {c.label}
          </text>
          <text x={c.x + 52} y={192} textAnchor="middle" className="font-mono uppercase fill-on-night-muted" fontSize="10" letterSpacing="0.6">
            {c.sub}
          </text>
        </g>
      ))}

      {/* 03 Graders */}
      <rect x="840" y="40" width="320" height="200" rx="20" className="fill-paper stroke-ink" strokeWidth="1.5" />
      <Badge x={866} y={66} n="03" />
      <Title x={894} y={74}>graders</Title>
      {[
        { y: 98, label: "code checks", box: "fill-lilac", text: "fill-ink", note: "first" },
        { y: 138, label: "llm judge", box: "fill-pink", text: "fill-on-pink", note: "rubric" },
        { y: 178, label: "human review", box: "fill-none stroke-ink", text: "fill-ink", note: "sample" },
      ].map((g) => (
        <g key={g.label}>
          <rect x="866" y={g.y} width="170" height="30" rx="15" className={g.box} strokeWidth="1.25" />
          <text x={951} y={g.y + 19} textAnchor="middle" className={`font-mono uppercase ${g.text}`} fontSize="11" letterSpacing="0.6">
            {g.label}
          </text>
          <Meta x={1052} y={g.y + 19}>{g.note}</Meta>
        </g>
      ))}

      {/* 04 Scorecard */}
      <rect x="840" y="400" width="320" height="220" rx="20" className="fill-lilac" />
      <Badge x={866} y={426} n="04" />
      <Title x={894} y={434}>scorecard</Title>
      {[
        ["success rate", "outcome"],
        ["pass^k", "consistency"],
        ["steps · cost · time", "efficiency"],
        ["policy breaks", "safety"],
      ].map(([a, b], i) => (
        <g key={a}>
          <Meta x={866} y={478 + i * 32} className="fill-ink">{a}</Meta>
          <text x={1136} y={478 + i * 32} textAnchor="end" className="font-mono uppercase fill-ink-2" fontSize="11.5" letterSpacing="0.6">
            {b}
          </text>
          {i < 3 && <path d={`M866 ${490 + i * 32}H1136`} className="stroke-ink" strokeOpacity="0.15" />}
        </g>
      ))}

      {/* 05 Release gate */}
      <rect x="440" y="400" width="320" height="220" rx="20" className="fill-paper stroke-ink" strokeWidth="1.5" />
      <Badge x={466} y={426} n="05" />
      <Title x={494} y={434}>release gate</Title>
      <Meta x={466} y={474}>no regression on the frozen set</Meta>
      <Meta x={466} y={496}>runs on every prompt + model change</Meta>
      <rect x="466" y="540" width="120" height="34" rx="17" className="fill-lilac" />
      <text x={526} y={562} textAnchor="middle" className="font-mono uppercase fill-ink" fontSize="11" letterSpacing="0.6">
        ship
      </text>
      <rect x="602" y="540" width="132" height="34" rx="17" className="fill-pink" />
      <text x={668} y={562} textAnchor="middle" className="font-mono uppercase fill-on-pink" fontSize="11" letterSpacing="0.6">
        block
      </text>

      {/* 06 Production */}
      <rect x="40" y="400" width="320" height="220" rx="20" className="fill-night" />
      <Badge x={66} y={426} n="06" dark />
      <Title x={94} y={434} className="fill-on-night">production</Title>
      <Meta x={66} y={474} className="fill-on-night-muted">trace every run</Meta>
      <Meta x={66} y={496} className="fill-on-night-muted">user feedback + online checks</Meta>
      <Meta x={66} y={518} className="fill-on-night-muted">alert on drift</Meta>
    </DiagramFrame>
  );
}
