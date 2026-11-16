"use client";

import { useState } from "react";
import { ExternalLink, Mail, Plus, Trash2, X } from "lucide-react";
import { GmailCard } from "@/components/GmailCard";
import { AppStatusPill, StageStepper, appSignal } from "@/components/status";
import { useDB } from "@/components/StoreProvider";
import { Badge, Button, Card, Empty, Input, Label, PageHeader, Select, Stat, StatusPill, Textarea, cx } from "@/components/ui";
import { parseJobEmail } from "@/lib/classify";
import { newApp, toLocalInput, withStatus } from "@/lib/career";
import { fmtDate, nowIso, startOfWeek } from "@/lib/dates";
import { appsSubmittedIn, careerFunnel, notifications } from "@/lib/engine";
import { APP_STATUSES, type AppStatus, type Application } from "@/lib/types";

const COLUMNS: { id: string; label: string; statuses: AppStatus[] }[] = [
  { id: "saved", label: "Saved", statuses: ["saved"] },
  { id: "applied", label: "Applied", statuses: ["applied"] },
  { id: "screening", label: "Screening", statuses: ["screening"] },
  { id: "interview", label: "Interview", statuses: ["interview"] },
  { id: "offer", label: "Offer", statuses: ["offer"] },
  { id: "closed", label: "Closed", statuses: ["rejected", "withdrawn"] },
];

function AppEditor({ app, onClose }: { app: Application; onClose: () => void }) {
  const { today, upsert, remove } = useDB();
  const [draft, setDraft] = useState(app);
  const set = <K extends keyof Application>(k: K, v: Application[K]) => setDraft((d) => ({ ...d, [k]: v }));

  async function save() {
    const next = draft.status !== app.status ? withStatus({ ...draft, status: app.status }, draft.status, today) : { ...draft, updatedAt: nowIso() };
    await upsert("applications", next);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/20" onClick={onClose}>
      <div className="h-full w-full max-w-md overflow-y-auto bg-surface p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{app.company ? "Edit application" : "New application"}</h2>
          <button onClick={onClose} className="text-muted"><X size={18} /></button>
        </div>
        <div className="grid gap-3">
          <Label text="Role"><Input value={draft.role} onChange={(e) => set("role", e.target.value)} /></Label>
          <Label text="Company"><Input value={draft.company} onChange={(e) => set("company", e.target.value)} /></Label>
          <Label text="Status"><Select value={draft.status} onChange={(e) => set("status", e.target.value as AppStatus)} options={APP_STATUSES.map((s) => ({ value: s, label: s[0].toUpperCase() + s.slice(1) }))} /></Label>
          <div className="grid grid-cols-2 gap-2">
            <Label text="Applied on"><Input type="date" value={draft.appliedDate ?? ""} onChange={(e) => set("appliedDate", e.target.value || undefined)} /></Label>
            <Label text="Follow up on"><Input type="date" value={draft.nextFollowUp ?? ""} onChange={(e) => set("nextFollowUp", e.target.value || undefined)} /></Label>
          </div>
          <Label text="Interview (date & time)"><Input type="datetime-local" value={toLocalInput(draft.interviewAt)} onChange={(e) => set("interviewAt", e.target.value ? new Date(e.target.value).toISOString() : undefined)} /></Label>
          <Label text="Job link"><Input value={draft.url ?? ""} onChange={(e) => set("url", e.target.value || undefined)} /></Label>
          <Label text="Contact (recruiter / email)"><Input value={draft.contact ?? ""} onChange={(e) => set("contact", e.target.value || undefined)} /></Label>
          <div className="grid grid-cols-2 gap-2">
            <Label text="Resume version"><Input value={draft.resumeVersion ?? ""} onChange={(e) => set("resumeVersion", e.target.value || undefined)} placeholder="e.g. PM-v3" /></Label>
            <Label text="Cover letter version"><Input value={draft.coverLetterVersion ?? ""} onChange={(e) => set("coverLetterVersion", e.target.value || undefined)} /></Label>
          </div>
          <Label text="Salary / rate"><Input value={draft.salary ?? ""} onChange={(e) => set("salary", e.target.value || undefined)} /></Label>
          <Label text="Notes"><Textarea value={draft.notes ?? ""} onChange={(e) => set("notes", e.target.value || undefined)} /></Label>
          {app.history.length > 0 && (
            <div className="text-xs text-muted">
              <div className="mb-1 font-medium">History</div>
              {app.history.map((h, i) => <div key={i}>{fmtDate(h.at.slice(0, 10), { month: "short", day: "numeric" })} — {h.status}</div>)}
            </div>
          )}
          <div className="flex justify-between pt-2">
            <Button variant="danger" onClick={() => confirm("Delete this application?") && (remove("applications", app.id), onClose())}><Trash2 size={14} /> Delete</Button>
            <Button variant="primary" onClick={save}>Save</Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function EmailPaste({ onParsed }: { onParsed: (a: Application) => void }) {
  const { db, today, upsert } = useDB();
  const [text, setText] = useState("");
  const [msg, setMsg] = useState("");

  async function run() {
    const p = parseJobEmail(text);
    if (!p.company && !p.role) return setMsg("Couldn't find a company or role. Add it manually instead.");
    const existing = db.applications.find((a) => p.company && a.company.toLowerCase() === p.company.toLowerCase() && (!p.role || a.role.toLowerCase() === p.role.toLowerCase()));
    const status: AppStatus = p.kind === "interview" ? "interview" : p.kind === "rejection" ? "rejected" : p.kind === "offer" ? "offer" : "applied";
    if (existing) {
      await upsert("applications", withStatus(existing, status, today));
      setMsg(`Updated ${existing.role} · ${existing.company} → ${status}`);
    } else {
      const a = newApp({ company: p.company ?? "", role: p.role ?? "", status, appliedDate: today, url: p.url, source: "email", history: [{ status, at: nowIso() }] });
      onParsed(a);
      setMsg("");
    }
    setText("");
  }

  return (
    <div className="space-y-2">
      <Textarea placeholder="Paste an application confirmation, interview invitation or rejection email…" value={text} onChange={(e) => setText(e.target.value)} />
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted">{msg || "Same parser Gmail sync uses — for emails from other inboxes."}</span>
        <Button onClick={run} disabled={!text.trim()}><Mail size={14} /> Detect</Button>
      </div>
    </div>
  );
}

export default function CareerPage() {
  const { db, today, upsert } = useDB();
  const [editing, setEditing] = useState<Application | null>(null);
  const funnel = careerFunnel(db);
  const weekApps = appsSubmittedIn(db, startOfWeek(today), today).length;
  const followUps = notifications(db, today).filter((n) => n.id.startsWith("fu-"));

  return (
    <>
      <PageHeader
        eyebrow="Pipeline"
        title="Career & income"
        subtitle="Applications, interviews and follow-ups. Capture jobs from the browser extension or paste employer emails."
        actions={<Button variant="primary" onClick={() => setEditing(newApp({}))}><Plus size={14} /> Add application</Button>}
      />

      <div className="mb-5 grid gap-5 lg:grid-cols-4">
        <Card><Stat label="Submitted this week" value={`${weekApps} / ${db.settings.weeklyApplicationsTarget}`} /></Card>
        <Card><Stat label="Response rate" value={`${funnel.responseRate}%`} sub={`${funnel.responded} of ${funnel.submitted}`} /></Card>
        <Card><Stat label="Interviews" value={funnel.interviews} sub={`${funnel.offers} offers`} /></Card>
        <Card><Stat label="Follow-ups due" value={followUps.length} sub={`after ${db.settings.followUpDays} days of silence`} /></Card>
      </div>

      <div className="mb-5 overflow-x-auto">
        <div className="grid min-w-[60rem] grid-cols-6 gap-3">
          {COLUMNS.map((col) => {
            const apps = db.applications.filter((a) => col.statuses.includes(a.status)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
            return (
              <div key={col.id} className="rounded-3xl bg-surface-2 p-2.5">
                <div className="mb-2.5 flex items-center justify-between px-1">
                  {col.id === "closed" ? <StatusPill tone="neutral">Closed</StatusPill> : <AppStatusPill status={col.statuses[0]} />}
                  <span className="text-xs font-semibold text-muted">{apps.length}</span>
                </div>
                <div className="space-y-2">
                  {apps.length === 0 && <div className="rounded-2xl border border-dashed border-line py-4 text-center text-[11px] text-faint">Empty</div>}
                  {apps.map((a) => {
                    const sig = appSignal(a, today, db.settings.followUpDays);
                    return (
                      <div key={a.id} onClick={() => setEditing(a)} className="cursor-pointer rounded-2xl border border-line bg-surface p-3 shadow-card transition-colors hover:border-accent">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-sm font-medium leading-tight text-ink">{a.role || "Untitled role"}</div>
                            <div className="truncate text-xs text-muted">{a.company}</div>
                          </div>
                          {a.url && <a href={a.url} target="_blank" rel="noreferrer" aria-label="Open job posting" onClick={(e) => e.stopPropagation()} className="shrink-0 text-faint hover:text-accent"><ExternalLink size={13} /></a>}
                        </div>
                        <div className="mt-2.5"><StageStepper app={a} /></div>
                        <div className="mt-2 flex flex-wrap items-center gap-1">
                          {col.id === "closed" && <AppStatusPill status={a.status} />}
                          {sig && <Badge tone={sig.tone}>{sig.label}</Badge>}
                          {a.source === "gmail" && <Badge tone="info"><Mail size={10} /> Gmail</Badge>}
                          {a.resumeVersion && <span className="text-[10px] text-faint">{a.resumeVersion}</span>}
                        </div>
                        {col.id === "saved" && (
                          <button onClick={(e) => { e.stopPropagation(); upsert("applications", withStatus(a, "applied", today)); }} className="mt-2.5 w-full rounded-xl bg-accent-soft py-1.5 text-xs font-medium text-accent hover:brightness-95">Mark applied</button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <GmailCard />
        <Card title="Paste an employer email">
          <EmailPaste onParsed={setEditing} />
        </Card>
        <Card title="Where you're losing opportunities">
          {funnel.submitted === 0 ? <Empty>Submit a few applications to see your funnel.</Empty> : (
            <div className="space-y-3 text-sm">
              {[
                ["Submitted", funnel.submitted],
                ["Got a response", funnel.responded],
                ["Interviewed", funnel.interviews],
                ["Offers", funnel.offers],
              ].map(([label, n]) => (
                <div key={label as string} className="flex items-center gap-3">
                  <span className="w-28 text-muted">{label}</span>
                  <div className="h-4 flex-1 overflow-hidden rounded bg-sunken"><div className="h-full bg-accent" style={{ width: `${((n as number) / funnel.submitted) * 100}%` }} /></div>
                  <span className="w-8 text-right">{n}</span>
                </div>
              ))}
              {funnel.leak && <p className="rounded-lg bg-warn-soft p-3 text-warn">{funnel.leak}</p>}
              {Object.keys(funnel.byResume).length > 1 && (
                <div>
                  <div className="mb-1 text-xs font-medium text-muted">Resume versions</div>
                  {Object.entries(funnel.byResume).map(([k, v]) => (
                    <div key={k} className={cx("flex justify-between text-xs", k === "unspecified" && "text-muted")}>
                      <span>{k}</span><span>{v.responses}/{v.sent} responses ({Math.round((v.responses / v.sent) * 100)}%)</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </Card>
      </div>

      {editing && <AppEditor app={editing} onClose={() => setEditing(null)} />}
    </>
  );
}
