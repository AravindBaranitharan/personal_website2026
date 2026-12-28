"use client";

import { useEffect, useRef, useState } from "react";

const LENGTH = 6;

type Props = {
  id: string;
  label: string;
  busyText: string;
  /** Checks the PIN. Throw an Error to show its message and clear the boxes. */
  onSubmit: (pin: string) => Promise<void>;
};

/** Six digit boxes that submit themselves once the last digit is in. */
export function PinInput({ id, label, busyText, onSubmit }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Typing works even when the box lost focus; otherwise 1–7 would switch sections in the app.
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
      await onSubmit(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't check the PIN.");
      setPin("");
      setBusy(false);
    }
  };

  return (
    <div className="hq-pin" data-error={error ? "" : undefined} data-busy={busy ? "" : undefined}>
      <label htmlFor={id}>{label}</label>
      <div className="hq-pin__boxes">
        <input
          ref={input}
          id={id}
          type="password"
          inputMode="numeric"
          autoComplete="off"
          autoFocus
          value={pin}
          onChange={(e) => void change(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${id}-msg`}
        />
        {Array.from({ length: LENGTH }, (_, i) => (
          <i key={i} aria-hidden="true" data-on={i < pin.length ? "" : undefined} data-next={i === pin.length ? "" : undefined} />
        ))}
      </div>
      <p id={`${id}-msg`} role="alert">
        {error ?? (busy ? busyText : "")}
      </p>
    </div>
  );
}
