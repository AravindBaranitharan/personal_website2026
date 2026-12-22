"use client";

import type { AdminState } from "@/lib/admin/types";

/** Placeholder: replaced by the integrations work (email digest, push, calendar feed, MCP). */
export function IntegrationsPanel({ integrations }: { integrations: AdminState["integrations"] }) {
  return (
    <ul className="adm-integrations">
      {Object.entries(integrations).map(([k, on]) => (
        <li key={k}>
          {k}: {on ? "connected" : "not set up"}
        </li>
      ))}
    </ul>
  );
}
