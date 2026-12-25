import { Fragment, type ReactNode } from "react";

/** **bold** and `code`, nothing else. */
export function Rich({ children }: { children: string }) {
  return children.split(/(\*\*[^*]+\*\*|`[^`]+`)/).map((part, i) => {
    if (part.startsWith("**") && part.length > 4) return <b key={i}>{part.slice(2, -2)}</b>;
    if (part.startsWith("`") && part.length > 2) return <code key={i}>{part.slice(1, -1)}</code>;
    return <Fragment key={i}>{part}</Fragment>;
  });
}

const KINDS = ["str", "com", "dec", "kw", "num", "fn"];
const PY =
  /([rbfuRBFU]{0,2}(?:"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'))|(#[^\n]*)|(^[ \t]*@[\w.]+)|(\b(?:and|as|assert|async|await|break|class|continue|def|del|elif|else|except|finally|for|from|global|if|import|in|is|lambda|nonlocal|not|or|pass|raise|return|try|while|with|yield|None|True|False)\b)|(\b\d[\d_]*(?:\.\d+)?(?:e[+-]?\d+)?\b)|(\b[A-Za-z_]\w*(?=\())/gm;

/** Small Python highlighter, enough for lesson code. */
export function Python({ source }: { source: string }) {
  const out: ReactNode[] = [];
  let at = 0;
  for (const m of source.matchAll(PY)) {
    if (m.index > at) out.push(source.slice(at, m.index));
    const kind = KINDS[m.slice(1).findIndex((v) => v !== undefined)];
    out.push(
      <span key={m.index} className={`hq-py-${kind}`}>
        {m[0]}
      </span>,
    );
    at = m.index + m[0].length;
  }
  out.push(source.slice(at));
  return <code>{out}</code>;
}
