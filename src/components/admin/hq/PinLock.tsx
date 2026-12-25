"use client";

import { useEffect, useRef, useState } from "react";
import type { PrepState } from "@/lib/admin/prep-plan";
import { api } from "../api";
import { Title } from "./HqView";

const LENGTH = 6;

/** The door to the prep section: six digits, checked on the server. */
export function PinLock({ onOpen }: { onOpen: (p: PrepState) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Typing works even when the box lost focus; otherwise 1–7 would switch sections here.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!/^\d$/.test(e.key) || e.metaKey || e.ctrlKey || e.altKey || e.target === input.current) return;
      e.stopPropagation();
      input.current?.focus();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  const change = async (value: string) => {
    if (busy) return;
    const next = value.replace(/\D/g, "").slice(0, LENGTH);
    setPin(next);
    if (next) setError(null);
    if (next.length < LENGTH) return;
    setBusy(true);
    try {
      onOpen(await api.unlockPrep(next));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't check the PIN.");
      setPin("");
      setBusy(false);
    }
  };

  return (
    <section className="hq-lock">
      <Title />
      <div className="hq-pin" data-error={error ? "" : undefined} data-busy={busy ? "" : undefined}>
        <label htmlFor="hq-pin">Enter your PIN to open your learning world</label>
        <div className="hq-pin__boxes">
          <input
            ref={input}
            id="hq-pin"
            type="password"
            inputMode="numeric"
            autoComplete="off"
            autoFocus
            value={pin}
            onChange={(e) => void change(e.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby="hq-pin-msg"
          />
          {Array.from({ length: LENGTH }, (_, i) => (
            <i key={i} aria-hidden="true" data-on={i < pin.length ? "" : undefined} data-next={i === pin.length ? "" : undefined} />
          ))}
        </div>
        <p id="hq-pin-msg" role="alert">
          {error ?? (busy ? "Opening…" : "")}
        </p>
      </div>
    </section>
  );
}

/** Two doors that slide apart over the section once the PIN is right. */
export function Gate({ onDone }: { onDone: () => void }) {
  return (
    <div className="hq-gate" aria-hidden="true">
      <i />
      <i onAnimationEnd={onDone} />
    </div>
  );
}
