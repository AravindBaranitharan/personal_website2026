// Team list and messages. Each person gets their own email, so nobody sees the other addresses.
import type { z } from "zod";
import type { Sql } from "./data";
import { emailStatus, getAdminMailer } from "./email-account";
import type { teamMemberInput, teamMessageInput } from "./schemas";
import type { TeamData, TeamMember, TeamMessage, TeamRecipient } from "./types";

const PARALLEL = 3;

const toMember = (r: Record<string, unknown>): TeamMember => ({ id: Number(r.id), name: r.name as string, email: r.email as string, role: (r.role as string | null) ?? null });
const toMessage = (r: Record<string, unknown>): TeamMessage => ({
  id: Number(r.id),
  subject: r.subject as string,
  body: r.body as string,
  critical: r.critical as boolean,
  recipients: r.recipients as TeamRecipient[],
  createdAt: new Date(r.created_at as string).toISOString(),
});

export async function listMembers(sql: Sql): Promise<TeamMember[]> {
  return (await sql`select id, name, email, role from admin_team_members order by lower(name), id`).map(toMember);
}

export async function loadTeam(sql: Sql): Promise<TeamData> {
  const [members, messages, email] = await Promise.all([
    listMembers(sql),
    sql`select id, subject, body, critical, recipients, created_at from admin_team_messages order by created_at desc limit 20`,
    emailStatus(sql),
  ]);
  return { members, messages: messages.map(toMessage), email };
}

/** Adds people; an address that's already on the team gets its name and role updated instead. */
export async function addMembers(sql: Sql, people: z.output<typeof teamMemberInput>[]) {
  const unique = [...new Map(people.map((p) => [p.email.toLowerCase(), p])).values()];
  await sql`
    insert into admin_team_members (name, email, role)
    select x->>'name', x->>'email', x->>'role' from jsonb_array_elements(${JSON.stringify(unique)}::jsonb) x
    on conflict (lower(email)) do update set name = excluded.name, role = coalesce(excluded.role, admin_team_members.role)`;
}

export async function updateMember(sql: Sql, id: number, p: z.output<typeof teamMemberInput>): Promise<"ok" | "missing" | "taken"> {
  const clash = await sql`select 1 from admin_team_members where lower(email) = lower(${p.email}) and id <> ${id}`;
  if (clash.length) return "taken";
  const rows = await sql`update admin_team_members set name = ${p.name}, email = ${p.email}, role = ${p.role ?? null} where id = ${id} returning id`;
  return rows.length ? "ok" : "missing";
}

export async function deleteMember(sql: Sql, id: number) {
  return (await sql`delete from admin_team_members where id = ${id} returning id`).length > 0;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
// "Priya Raj" and "Raj, Priya" are both Priya.
const firstName = (name: string) => (name.split(",")[1]?.trim() || name).split(/[\s,]+/)[0];
const personal = (s: string, name: string) => s.replace(/\{name\}/gi, () => firstName(name));

export function renderTeamEmail(m: { subject: string; body: string; critical: boolean }, name: string) {
  const subject = `${m.critical ? "[Critical] " : ""}${personal(m.subject, name)}`;
  const text = personal(m.body, name);
  const banner = m.critical
    ? `<p style="margin:0 0 16px;padding:10px 14px;border-left:4px solid #d92d20;background:#fef3f2;color:#912018;font-weight:600;">Critical: please read this now.</p>`
    : "";
  const html = `<!doctype html><html><body style="margin:0;padding:16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;font-size:15px;line-height:1.6;color:#1a1a1a;">${banner}<div>${esc(text).replace(/\r?\n/g, "<br>")}</div></body></html>`;
  return { subject, html, text: m.critical ? `CRITICAL: please read this now.\n\n${text}` : text };
}

export type SendResult = { ok: true; message: TeamMessage; duplicate: boolean } | { ok: false; status: number; error: string };

export async function sendTeamMessage(sql: Sql, input: z.output<typeof teamMessageInput>): Promise<SendResult> {
  const everyone = await listMembers(sql);
  const people = input.to === "all" ? everyone : everyone.filter((m) => (input.to as number[]).includes(m.id));
  if (!people.length) return { ok: false, status: 400, error: "Pick at least one person on your team." };
  if (input.to !== "all" && people.length !== new Set(input.to).size) return { ok: false, status: 400, error: "Someone you picked is no longer on the team. Check the list and try again." };
  const mailer = await getAdminMailer(sql);
  if (!mailer) return { ok: false, status: 503, error: "Connect your email account first." };

  const recipients: TeamRecipient[] = people.map((p) => ({ name: p.name, email: p.email, status: "pending" }));
  // Claimed before anything goes out: the same requestId can't send twice.
  const claimed = await sql`
    insert into admin_team_messages (request_id, subject, body, critical, recipients)
    values (${input.requestId}::uuid, ${input.subject}, ${input.body}, ${input.critical}, ${JSON.stringify(recipients)}::jsonb)
    on conflict (request_id) do nothing
    returning id, subject, body, critical, recipients, created_at`;
  if (!claimed.length) {
    const [row] = await sql`select id, subject, body, critical, recipients, created_at from admin_team_messages where request_id = ${input.requestId}::uuid`;
    const earlier = toMessage(row);
    if (earlier.subject !== input.subject || earlier.body !== input.body || earlier.critical !== input.critical)
      return { ok: false, status: 409, error: "An earlier version of this message already went out. Check your sent messages before sending this one." };
    return { ok: true, message: earlier, duplicate: true };
  }
  const message = toMessage(claimed[0]);

  const queue = [...recipients];
  const worker = async () => {
    for (let r = queue.shift(); r; r = queue.shift()) {
      try {
        const mail = renderTeamEmail(input, r.name);
        await mailer.transporter.sendMail({ from: mailer.mailOptions.from, to: { name: r.name, address: r.email }, ...mail, ...(input.critical ? { priority: "high" as const } : {}) });
        r.status = "sent";
      } catch (err) {
        console.error("Team message failed:", (err as { code?: string }).code ?? "unknown");
        r.status = "failed";
      }
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  mailer.transporter.close();
  await sql`update admin_team_messages set recipients = ${JSON.stringify(recipients)}::jsonb where id = ${message.id}`;
  return { ok: true, message: { ...message, recipients }, duplicate: false };
}
