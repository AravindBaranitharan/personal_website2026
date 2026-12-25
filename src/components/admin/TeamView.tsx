"use client";

import { useState } from "react";
import type { TeamData, TeamMember, TeamMessage } from "@/lib/admin/types";
import type { Toast } from "./AdminApp";
import { api, ApiError, type MemberDraft } from "./api";
import { EmailAccountCard } from "./EmailAccountCard";
import { Modal } from "./TaskEditor";
import { Avatar, dayIn, Empty, formatTime } from "./ui";

type Props = { team: TeamData | null; onTeam: (t: TeamData) => void; toast: (t: Omit<Toast, "id">) => void };
type Draft = { to: "all" | number[]; subject: string; body: string; critical: boolean };

const BLANK: Draft = { to: "all", subject: "", body: "", critical: false };
// Kept outside the component so switching sections doesn't lose a half-written message.
const saved = { draft: BLANK };
const keepDraft = (d: Draft) => {
  saved.draft = d;
  return d;
};

const message = (err: unknown) => (err instanceof Error ? err.message : "Something went wrong.");
const people = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;

/** "Priya, priya@x.com, Designer", "Priya <priya@x.com>" or just an address; one person per line. */
export function parsePeople(text: string): { members: MemberDraft[]; bad: string[] } {
  const members: MemberDraft[] = [];
  const bad: string[] = [];
  for (const line of text.split("\n").map((l) => l.trim()).filter(Boolean)) {
    const email = line.match(/[^\s<>,;:"()]+@[^\s<>,;:"()]+\.[^\s<>,;:"()]+/)?.[0];
    if (!email) {
      bad.push(line);
      continue;
    }
    // In "Rao, Dev" <dev@x.com> the comma belongs to the name.
    const quoted = line.match(/"([^"]+)"/)?.[1];
    const [name, role] = [...(quoted ? [quoted] : []), ...line.replace(/"[^"]*"/, "").replace(email, "").split(/[,;\t<>]+/)]
      .map((s) => s.replace(/^[\s"-]+|[\s"-]+$/g, ""))
      .filter(Boolean);
    const fallback = email.split("@")[0].replace(/[._\d]+/g, " ").trim() || email;
    members.push({ name: name ?? fallback.charAt(0).toUpperCase() + fallback.slice(1), email, role: role ?? null });
  }
  return { members, bad };
}

export function TeamView({ team, onTeam, toast, timezone }: Props & { timezone: string }) {
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<TeamMember | null>(null);
  if (!team) return <p className="adm-muted">Loading…</p>;
  return (
    <div>
      <header className="adm-section__head">
        <h1 className="adm-page-title">Team</h1>
        <button className="adm-btn adm-btn--pink" onClick={() => setAdding(true)}>
          + Add people
        </button>
      </header>
      <div className="adm-team">
        <div className="adm-team__main">
          {team.email.configured ? null : <EmailAccountCard team={team} onTeam={onTeam} toast={toast} />}
          <Composer team={team} onTeam={onTeam} toast={toast} onAdd={() => setAdding(true)} />
        </div>
        <div className="adm-team__side">
          <section className="adm-card" aria-labelledby="adm-people-h">
            <h2 id="adm-people-h">People · {team.members.length}</h2>
            {team.members.length ? (
              <ul className="adm-people">
                {team.members.map((m) => (
                  <li key={m.id}>
                    <button className="adm-person" onClick={() => setEditing(m)} aria-label={`Edit ${m.name}`}>
                      <Avatar name={m.name} />
                      <span className="adm-person__text">
                        <b>{m.name}</b>
                        <span>{m.role ? `${m.role} · ${m.email}` : m.email}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty title="No one here yet.">Add your team’s names and email addresses to start.</Empty>
            )}
          </section>
          <section className="adm-card" aria-labelledby="adm-sent-h">
            <h2 id="adm-sent-h">Sent messages</h2>
            {team.messages.length ? (
              <ul className="adm-sent">
                {team.messages.map((m) => (
                  <SentItem key={m.id} m={m} timezone={timezone} />
                ))}
              </ul>
            ) : (
              <Empty title="Nothing sent yet." />
            )}
          </section>
        </div>
      </div>
      {adding ? <AddPeople onClose={() => setAdding(false)} onTeam={onTeam} toast={toast} /> : null}
      {editing ? <EditPerson member={editing} onClose={() => setEditing(null)} onTeam={onTeam} toast={toast} /> : null}
    </div>
  );
}

function Composer({ team, onTeam, toast, onAdd }: { team: TeamData; onAdd: () => void } & Pick<Props, "onTeam" | "toast">) {
  const [draft, setDraft] = useState<Draft>(() => saved.draft);
  // A new id per message: retrying the same one after a lost connection can't send it twice.
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const patch = (p: Partial<Draft>) => setDraft(keepDraft({ ...draft, ...p }));
  const { members } = team;
  const picked = draft.to === "all" ? members : members.filter((m) => (draft.to as number[]).includes(m.id));

  const toggle = (id: number) => {
    const now = draft.to === "all" ? [] : draft.to;
    patch({ to: now.includes(id) ? now.filter((x) => x !== id) : [...now, id] });
  };

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const who = picked.length <= 3 ? picked.map((p) => p.name).join(", ") : people(picked.length);
    if (!confirm(`Send “${draft.subject.trim()}”${draft.critical ? " as critical" : ""} to ${who}?`)) return;
    setBusy(true);
    try {
      const res = await api.sendMessage({ requestId, ...draft, to: draft.to === "all" ? "all" : picked.map((p) => p.id) });
      onTeam(res.team);
      const failed = res.message.recipients.filter((r) => r.status === "failed");
      if (res.message.recipients.some((r) => r.status === "pending")) toast({ text: "That message is already on its way. Check Sent messages in a minute." });
      else if (failed.length === 0) toast({ text: `Sent to ${people(res.message.recipients.length)}.`, tone: "win" });
      else toast({ text: `Couldn't send to ${failed.map((r) => r.name).join(", ")}.`, tone: "error" });
      // Anyone it didn't reach stays picked, so sending again only goes to them.
      const missed = new Set(failed.map((r) => r.email));
      patch(failed.length ? { to: res.team.members.filter((p) => missed.has(p.email)).map((p) => p.id) } : { ...BLANK });
      setRequestId(crypto.randomUUID());
    } catch (err) {
      toast({ text: message(err), tone: "error" });
      if (err instanceof ApiError && err.status === 409) {
        // The lost attempt did go out; this edited one is a new message.
        setRequestId(crypto.randomUUID());
        api.team().then(onTeam, () => {});
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="adm-card" aria-labelledby="adm-compose-h">
      <h2 id="adm-compose-h">New message</h2>
      <form className="adm-form" onSubmit={send}>
        <div className="adm-field">
          <span>To</span>
          <div className="adm-to" role="group" aria-label="Recipients">
            <button type="button" className="adm-chip adm-chip--btn" aria-pressed={draft.to === "all"} onClick={() => patch({ to: draft.to === "all" ? [] : "all" })}>
              Everyone ({members.length})
            </button>
            {members.map((m) => (
              <button type="button" key={m.id} className="adm-chip adm-chip--btn" aria-pressed={draft.to !== "all" && draft.to.includes(m.id)} onClick={() => toggle(m.id)}>
                {m.name}
              </button>
            ))}
            {members.length ? null : (
              <button type="button" className="adm-link" onClick={onAdd}>
                Add people first →
              </button>
            )}
          </div>
        </div>
        <label className="adm-field">
          <span>Subject</span>
          <input className="adm-input" value={draft.subject} onChange={(e) => patch({ subject: e.target.value })} maxLength={160} required placeholder="Standup moved to 11:00" />
        </label>
        <label className="adm-field">
          <span>Message</span>
          <textarea className="adm-input" rows={9} value={draft.body} onChange={(e) => patch({ body: e.target.value })} maxLength={8000} required placeholder={"Hi {name},\n\nToday's standup is at 11:00 instead of 10:30."} />
        </label>
        <p className="adm-muted adm-small adm-form__hint">
          {"{name}"} becomes each person’s first name. Everyone gets their own email, so addresses stay private.
        </p>
        <div className="adm-form__foot">
          <label className="adm-toggle" data-on={draft.critical ? "" : undefined}>
            <input type="checkbox" checked={draft.critical} onChange={(e) => patch({ critical: e.target.checked })} />
            Critical
          </label>
          <button className="adm-btn adm-btn--pink" type="submit" disabled={busy || !team.email.configured || !picked.length || !draft.subject.trim() || !draft.body.trim()}>
            {busy ? "Sending…" : picked.length ? `Send to ${people(picked.length)}` : "Send"}
          </button>
        </div>
      </form>
    </section>
  );
}

function SentItem({ m, timezone }: { m: TeamMessage; timezone: string }) {
  const sent = m.recipients.filter((r) => r.status === "sent").length;
  const failed = m.recipients.filter((r) => r.status === "failed");
  const waiting = m.recipients.length - sent - failed.length;
  return (
    <li>
      <details className="adm-sent__item">
        <summary>
          <span className="adm-sent__subject">
            {m.critical ? <span className="adm-critical">Critical</span> : null}
            {m.subject}
          </span>
          <span className="adm-sent__meta">
            {dayIn(m.createdAt, timezone)} {formatTime(m.createdAt, timezone)} · sent to {people(sent)}
            {failed.length ? <b> · failed: {failed.map((r) => r.name).join(", ")}</b> : null}
            {waiting ? ` · ${waiting} not confirmed` : ""}
          </span>
        </summary>
        <p className="adm-sent__body">{m.body}</p>
        <p className="adm-muted adm-small">To: {m.recipients.map((r) => r.name).join(", ")}</p>
      </details>
    </li>
  );
}

function AddPeople({ onClose, onTeam, toast }: { onClose: () => void } & Pick<Props, "onTeam" | "toast">) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const { members, bad } = parsePeople(text);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      onTeam(await api.addMembers(members));
      toast({ text: `Added ${people(members.length)}.`, tone: "win" });
      onClose();
    } catch (err) {
      toast({ text: message(err), tone: "error" });
      setBusy(false);
    }
  }
  return (
    <Modal title="Add people" onClose={onClose}>
      <form className="adm-form" onSubmit={save}>
        <label className="adm-field">
          <span>One person per line: name, email, role (optional)</span>
          <textarea className="adm-input" rows={7} autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder={"Priya, priya@example.com, Designer\nKarthik, karthik@example.com"} />
        </label>
        {members.length ? (
          <ul className="adm-people adm-people--preview">
            {members.map((m, i) => (
              <li key={`${m.email}-${i}`} className="adm-person">
                <Avatar name={m.name} />
                <span className="adm-person__text">
                  <b>{m.name}</b>
                  <span>{m.role ? `${m.role} · ${m.email}` : m.email}</span>
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        {bad.length ? <p className="adm-error">No email address found in: {bad.join(" / ")}</p> : null}
        <div className="adm-form__foot">
          <button type="button" className="adm-btn adm-btn--ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="adm-btn adm-btn--pink" disabled={busy || !members.length || bad.length > 0}>
            {members.length ? `Add ${people(members.length)}` : "Add"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function EditPerson({ member, onClose, onTeam, toast }: { member: TeamMember; onClose: () => void } & Pick<Props, "onTeam" | "toast">) {
  const [name, setName] = useState(member.name);
  const [email, setEmail] = useState(member.email);
  const [role, setRole] = useState(member.role ?? "");
  const [busy, setBusy] = useState(false);
  const act = async (run: () => Promise<TeamData>, text: string) => {
    setBusy(true);
    try {
      onTeam(await run());
      toast({ text });
      onClose();
    } catch (err) {
      toast({ text: message(err), tone: "error" });
      setBusy(false);
    }
  };
  return (
    <Modal title="Edit person" onClose={onClose}>
      <form
        className="adm-form"
        onSubmit={(e) => {
          e.preventDefault();
          void act(() => api.updateMember(member.id, { name, email, role }), "Saved.");
        }}
      >
        <label className="adm-field">
          <span>Name</span>
          <input className="adm-input" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} />
        </label>
        <label className="adm-field">
          <span>Email</span>
          <input className="adm-input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={254} />
        </label>
        <label className="adm-field">
          <span>Role (optional)</span>
          <input className="adm-input" value={role} onChange={(e) => setRole(e.target.value)} maxLength={80} />
        </label>
        <div className="adm-form__foot">
          <button
            type="button"
            className="adm-btn adm-btn--danger"
            disabled={busy}
            onClick={() => confirm(`Remove ${member.name} from your team?`) && void act(() => api.deleteMember(member.id), `Removed ${member.name}.`)}
          >
            Remove
          </button>
          <button className="adm-btn adm-btn--pink" disabled={busy}>
            Save
          </button>
        </div>
      </form>
    </Modal>
  );
}
