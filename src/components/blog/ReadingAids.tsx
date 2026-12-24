"use client";

import { useEffect, useRef, useState } from "react";

type Concept = { id: string; title: string };

/**
 * Thin pink bar pinned to the top edge that fills as you read the article body (`targetId`).
 * Scroll-linked, not animated, so it stays on under reduced motion; it is decorative, so screen readers skip it.
 */
export function ReadingProgress({ targetId }: { targetId: string }) {
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const bar = barRef.current;
    const target = document.getElementById(targetId);
    if (!bar || !target) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const rect = target.getBoundingClientRect();
      // 0 when the body's top reaches the top of the screen, 1 when its end reaches the bottom.
      const total = rect.height - window.innerHeight;
      const progress = total > 0 ? Math.min(1, Math.max(0, -rect.top / total)) : rect.top < 0 ? 1 : 0;
      bar.style.transform = `scaleX(${progress.toFixed(4)})`;
      bar.dataset.visible = progress > 0 && progress < 1 ? "true" : progress >= 1 ? "done" : "false";
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    raf = requestAnimationFrame(update);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [targetId]);

  return (
    <div className="ar-progress" aria-hidden="true">
      <div ref={barRef} className="ar-progress__bar" />
    </div>
  );
}

/** Index of the last heading whose top has passed 30% of the viewport, or -1 before the first one. */
function useActiveHeading(ids: string[]) {
  const [active, setActive] = useState(-1);
  const key = ids.join(" ");

  useEffect(() => {
    const headings = key.split(" ").map((id) => document.getElementById(id));
    let raf = 0;
    const pick = () => {
      raf = 0;
      const line = window.innerHeight * 0.3;
      let current = -1;
      headings.forEach((el, i) => {
        if (el && el.getBoundingClientRect().top <= line) current = i;
      });
      setActive(current);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(pick);
    };
    raf = requestAnimationFrame(pick);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [key]);

  return active;
}

/** Sticky contents for wide screens. The section being read is marked (aria-current) and its number turns pink. */
export function PostToc({ concepts }: { concepts: Concept[] }) {
  const active = useActiveHeading(concepts.map((c) => c.id));

  return (
    <ol className="ar-toc m-0 grid list-none gap-[var(--space-1)] p-0">
      {concepts.map((c, i) => (
        <li key={c.id}>
          <a href={`#${c.id}`} className="ar-toc__link" aria-current={i === active ? "location" : undefined}>
            <span className="ar-toc__num">{String(i + 1).padStart(2, "0")}</span>
            <span>{c.title}</span>
          </a>
        </li>
      ))}
    </ol>
  );
}

/** Collapsible contents for phones and tablets, where the sticky column doesn't fit. Picking a section closes it. */
export function MobileToc({ concepts }: { concepts: Concept[] }) {
  const ref = useRef<HTMLDetailsElement>(null);

  return (
    <details ref={ref} className="ar-mtoc lg:hidden">
      <summary className="ar-mtoc__summary">
        <span className="ar-mono">In this post</span>
        <span className="ar-mono ar-muted">{concepts.length} sections</span>
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
          <path d="M8 3v10M3 8h10" />
        </svg>
      </summary>
      <ol className="m-0 grid list-none gap-[var(--space-1)] p-0 pt-[var(--space-2)]">
        {concepts.map((c, i) => (
          <li key={c.id}>
            <a
              href={`#${c.id}`}
              className="ar-toc__link"
              onClick={() => {
                if (ref.current) ref.current.open = false;
              }}
            >
              <span className="ar-toc__num">{String(i + 1).padStart(2, "0")}</span>
              <span>{c.title}</span>
            </a>
          </li>
        ))}
      </ol>
    </details>
  );
}
