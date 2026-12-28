"use client";

import type { PrepState } from "@/lib/admin/prep-plan";
import { api } from "../api";
import { PinInput } from "../PinInput";
import { Title } from "./HqView";

/** The door to the prep section: six digits, checked on the server. */
export function PinLock({ onOpen }: { onOpen: (p: PrepState) => void }) {
  return (
    <section className="hq-lock">
      <Title />
      <PinInput
        id="hq-pin"
        label="Enter your PIN to open your learning world"
        busyText="Opening…"
        onSubmit={async (pin) => onOpen(await api.unlockPrep(pin))}
      />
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
