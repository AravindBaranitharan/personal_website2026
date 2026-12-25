// The owner's sending account. Set in the admin app (stored encrypted), falling back to the SMTP_*/EMAIL variables.
import nodemailer from "nodemailer";
import type { z } from "zod";
import { getMailer, type MailerConfig } from "@/lib/mailer";
import type { Sql } from "./data";
import type { emailAccountInput } from "./schemas";
import { seal, unseal } from "./secret-box";
import type { EmailStatus } from "./types";

type Stored = { address: string; fromName: string | null; host: string | null; port: number; password: string };

function transport(a: { address: string; host: string | null; port: number }, pass: string) {
  const auth = { user: a.address, pass };
  const timeouts = { connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 25_000 };
  return a.host
    ? nodemailer.createTransport({ host: a.host, port: a.port, secure: a.port === 465, requireTLS: a.port !== 465, auth, ...timeouts })
    : nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth, ...timeouts });
}

async function stored(sql: Sql): Promise<Stored | null> {
  const rows = await sql`select value from admin_settings where key = 'email_account'`;
  return rows.length ? (rows[0].value as Stored) : null;
}

export async function emailStatus(sql: Sql): Promise<EmailStatus> {
  const a = await stored(sql);
  if (a && unseal(a.password) !== null) return { configured: true, source: "app", address: a.address, fromName: a.fromName };
  const env = getMailer();
  return env ? { configured: true, source: "env", address: env.mailOptions.from, fromName: null } : { configured: false, source: null, address: null, fromName: null };
}

/** Transport for everything the admin app sends: team messages, the digest and reminder emails. */
export async function getAdminMailer(sql: Sql): Promise<MailerConfig | null> {
  const a = await stored(sql);
  const pass = a ? unseal(a.password) : null;
  if (!a || pass === null) return getMailer();
  const from = a.fromName ? `"${a.fromName.replace(/["\\\r\n]/g, "")}" <${a.address}>` : a.address;
  return { transporter: transport(a, pass), mailOptions: { from, to: a.address } };
}

/** Signs in to the mail server first, so a wrong password is caught here and never saved. */
export async function saveEmailAccount(sql: Sql, input: z.output<typeof emailAccountInput>): Promise<{ ok: true } | { ok: false; message: string }> {
  // Google shows app passwords as "abcd efgh ijkl mnop"; the spaces aren't part of it.
  const password = input.host ? input.password : input.password.replace(/\s+/g, "");
  const account = { address: input.address, fromName: input.fromName ?? null, host: input.host ?? null, port: input.port ?? 587 };
  const t = transport(account, password);
  try {
    await t.verify();
  } catch (err) {
    const code = (err as { code?: string }).code;
    console.error("Email account check failed:", code ?? "unknown");
    return {
      ok: false,
      message:
        code === "EAUTH"
          ? input.host
            ? "The mail server refused that address and password."
            : "Gmail refused that. Use a 16-letter app password, not your normal Gmail password."
          : "Couldn't reach the mail server. Check the server name and port, then try again.",
    };
  } finally {
    t.close();
  }
  const value = JSON.stringify({ ...account, password: seal(password) } satisfies Stored);
  await sql`insert into admin_settings (key, value) values ('email_account', ${value}::jsonb)
    on conflict (key) do update set value = excluded.value, updated_at = now()`;
  return { ok: true };
}

export async function deleteEmailAccount(sql: Sql) {
  await sql`delete from admin_settings where key = 'email_account'`;
}
