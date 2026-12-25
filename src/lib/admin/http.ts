import type { ZodType } from "zod";
import { getSql } from "@/lib/db";
import { isAdmin, isPrepUnlocked, unauthorized } from "./auth";
import type { Sql } from "./data";

const MAX_BODY_BYTES = 16 * 1024;

export function jsonError(status: number, message: string, issues?: unknown) {
  return Response.json({ success: false, message, ...(issues ? { issues } : {}) }, { status });
}

/** Session + database guard for admin route handlers. Returns the sql client or the response to send. */
export async function guard(): Promise<{ sql: Sql } | { error: Response }> {
  if (!(await isAdmin())) return { error: unauthorized() };
  const sql = getSql();
  if (!sql) return { error: jsonError(503, "DATABASE_URL isn't set, so there's nowhere to keep your routine yet.") };
  return { sql };
}

/** Like guard(), for the prep section: it also needs the PIN. 423 tells the app to show the PIN screen. */
export async function guardPrep(): Promise<{ sql: Sql } | { error: Response }> {
  const g = await guard();
  if ("error" in g || (await isPrepUnlocked())) return g;
  return { error: jsonError(423, "Enter your PIN to open this section.") };
}

/** Reads and validates a JSON body against a zod schema. */
export async function parseBody<T>(request: Request, schema: ZodType<T>, maxBytes = MAX_BODY_BYTES): Promise<{ data: T } | { error: Response }> {
  const raw = await request.text();
  if (raw.length > maxBytes) return { error: jsonError(413, "That's too much to send at once.") };
  let body: unknown;
  try {
    body = raw ? JSON.parse(raw) : {};
  } catch {
    return { error: jsonError(400, "The request body must be valid JSON.") };
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return { error: jsonError(400, first?.message ?? "Check the fields and try again.", parsed.error.flatten()) };
  }
  return { data: parsed.data };
}

export function parseId(raw: string): number | null {
  const id = Number(raw);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export function serverError(label: string, err: unknown) {
  console.error(`${label}:`, err instanceof Error ? err.message : err);
  return jsonError(500, "Something went wrong on the server. Try again in a moment.");
}
