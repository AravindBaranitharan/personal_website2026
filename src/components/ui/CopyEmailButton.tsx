"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Copies an address to the clipboard and announces the result. The address itself stays visible beside it.
 * `className` swaps the look (the contact section uses a small secondary button, the footer a mono text button).
 */
export function CopyEmailButton({
  email,
  className = "ar-btn ar-btn--secondary ar-btn--sm",
  label = "Copy email",
}: {
  email: string;
  className?: string;
  label?: string;
}) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(email);
      setState("copied");
    } catch {
      setState("failed");
    }
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState("idle"), 2400);
  }

  return (
    <>
      <button type="button" className={className} onClick={copy} data-state={state}>
        {state === "copied" ? "Copied" : label}
      </button>
      <span role="status" aria-live="polite" className="ar-sr">
        {state === "copied" ? "Email address copied to the clipboard." : state === "failed" ? "Couldn't copy. Select the address to copy it." : ""}
      </span>
    </>
  );
}
