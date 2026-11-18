"use client";

import { useState } from "react";
import Link from "next/link";
import { Bell, Bookmark, ExternalLink, Link2, Mail, Mic, Plus, Send, Trash2, X } from "lucide-react";
import { useAppUI } from "@/components/AppUI";
import { GmailCard } from "@/components/GmailCard";
import { ReminderPicker } from "@/components/tasks";
import { AppStatusPill, StageStepper, appSignal } from "@/components/status";
import { useDB } from "@/components/StoreProvider";
import { Badge, Button, Card, Empty, Input, Label, PageHeader, Select, Stat, StatusPill, Textarea, cx } from "@/components/ui";
import { parseJobEmail } from "@/lib/classify";
import { companyFromUrl, newApp, toLocalInput, withStatus } from "@/lib/career";
import { addDays, fmtDate, nowIso, startOfWeek } from "@/lib/dates";
import { askNotificationPermission, describeReminder, normalizeUrl, reminderIso, type ReminderPreset } from "@/lib/reminders";
import { appsSubmittedIn, careerFunnel, notifications } from "@/lib/engine";
import { readiness } from "@/lib/interview";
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
    const base = draft.remindAt !== app.remindAt ? { ...draft, remindedAt: undefined } : draft;
    if (base.remindAt && !base.remindedAt) askNotificationPermission();
    const next = draft.status !== app.status ? withStatus({ ...base, status: app.status }, draft.status, today) : { ...base, updatedAt: nowIso() };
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
          <div className="grid grid-cols-2 gap-2">
            <Label text="Apply by"><Input type="date" value={draft.applyBy ?? ""} onChange={(e) => set("applyBy", e.target.value || undefined)} /></Label>
            <Label text="Reminder"><Input type="datetime-local" value={toLocalInput(draft.remindAt)} onChange={(e) => set("remindAt", e.target.value ? new Date(e.target.value).toISOString() : undefined)} /></Label>
          </div>
          <Label text="Interview (date & time)"><Input type="datetime-local" value={toLocalInput(draft.interviewAt)} onChange={(e) => set("interviewAt", e.target.value ? new Date(e.target.value).toISOString() : undefined)} /></Label>
          <div className="grid grid-cols-2 gap-2">
            <Label text="Job link"><Input value={draft.url ?? ""} onChange={(e) => set("url", e.target.value || undefined)} /></Label>
            <Label text="Applied via"><Select value={draft.channel ?? ""} onChange={(e) => set("channel", e.target.value || undefined)} options={[{ value: "", label: "—" }, ...CHANNELS.map((c) => ({ value: c, label: c }))]} /></Label>
          </div>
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

function SavedJobDialog({ onClose }: { onClose: () => void }) {
  const { today, upsert } = useDB();
  const { toast } = useAppUI();
  const [role, setRole] = useState("");
  const [company, setCompany] = useState("");
  const [companyTouched, setCompanyTouched] = useState(false);
  const [link, setLink] = useState("");
  const [applyBy, setApplyBy] = useState(addDays(today, 2));
  const [chosenPreset, setChosenPreset] = useState<ReminderPreset | null>(null);
  const [custom, setCustom] = useState("");
  const [notes, setNotes] = useState("");

  const url = normalizeUrl(link);
  const linkInvalid = link.trim() !== "" && !url;
  const shownCompany = companyTouched ? company : company || (url ? companyFromUrl(url) ?? "" : "");
  const preset = chosenPreset ?? (applyBy ? "morning" : "none");
  const customValue = custom || `${applyBy || today}T09:00`;
  const remindAt = reminderIso(applyBy || undefined, preset, customValue);
  const canSave = (role.trim() || shownCompany.trim() || url) && !linkInvalid;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!canSave) return;
    if (remindAt) askNotificationPermission();
    await upsert("applications", newApp({ role: role.trim(), company: shownCompany.trim(), url, applyBy: applyBy || undefined, remindAt, notes: notes.trim() || undefined, status: "saved", source: "manual" }));
    toast(remindAt ? `Saved · reminder ${describeReminder(remindAt, today)}` : "Saved to apply later");
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/30 p-4 pt-[10vh] backdrop-blur-[2px]" onClick={onClose}>
      <form onSubmit={save} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.key === "Escape" && onClose()} className="w-full max-w-lg rounded-3xl bg-surface p-6 shadow-xl animate-in">
        <div className="mb-5 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-ink">Save a job for later</h2>
            <p className="text-sm text-muted">Keep the link and get a nudge before you plan to apply.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1 text-muted hover:bg-sunken"><X size={18} /></button>
        </div>
        <div className="grid gap-3">
          <Label text="Job link">
            <div className="relative">
              <Link2 size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
              <Input autoFocus className={cx("pl-8", linkInvalid && "border-danger")} placeholder="Paste the job posting URL" value={link} onChange={(e) => setLink(e.target.value)} />
            </div>
          </Label>
          <div className="grid gap-3 sm:grid-cols-2">
            <Label text="Role"><Input placeholder="e.g. Product Manager" value={role} onChange={(e) => setRole(e.target.value)} /></Label>
            <Label text="Company"><Input placeholder="e.g. Acme" value={shownCompany} onChange={(e) => { setCompany(e.target.value); setCompanyTouched(true); }} /></Label>
          </div>
          <div className="grid gap-3 sm:grid-cols-[10rem_minmax(0,1fr)]">
            <Label text="Apply by"><Input type="date" value={applyBy} onChange={(e) => setApplyBy(e.target.value)} /></Label>
            <Label text="Reminder"><ReminderPicker date={applyBy || undefined} preset={preset} onPreset={setChosenPreset} custom={customValue} onCustom={setCustom} /></Label>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-muted">
            {remindAt ? <><Bell size={12} className="text-accent" /> Daymark will remind you {describeReminder(remindAt, today)}</> : "No reminder"}
          </div>
          <Label text="Notes (optional)"><Textarea placeholder="Why it's a fit, who to contact, salary range…" value={notes} onChange={(e) => setNotes(e.target.value)} /></Label>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={!canSave}><Bookmark size={14} /> Save job</Button>
        </div>
      </form>
    </div>
  );
}

const CHANNELS = ["Company website", "LinkedIn", "Indeed", "Upwork", "Referral", "Recruiter", "Email", "Other"];

function guessChannel(url?: string): string {
  if (!url) return "";
  const host = (() => {
    try {
      return new URL(url).hostname;
    } catch {
      return "";
    }
  })();
  if (/linkedin\./.test(host)) return "LinkedIn";
  if (/indeed\./.test(host)) return "Indeed";
  if (/upwork\./.test(host)) return "Upwork";
  return host ? "Company website" : "";
}

/** Logs an application Gmail didn't catch, or confirms a saved job as applied. */
function AppliedDialog({ from, onClose }: { from?: Application; onClose: () => void }) {
  const { db, today, upsert } = useDB();
  const { toast } = useAppUI();
  const [link, setLink] = useState(from?.url ?? "");
  const [role, setRole] = useState(from?.role ?? "");
  const [company, setCompany] = useState(from?.company ?? "");
  const [companyTouched, setCompanyTouched] = useState(Boolean(from?.company));
  const [appliedOn, setAppliedOn] = useState(today);
  const [channel, setChannel] = useState(from?.channel ?? "");
  const [resume, setResume] = useState(from?.resumeVersion ?? "");
  const [followDays, setFollowDays] = useState(String(db.settings.followUpDays));
  const [notes, setNotes] = useState(from?.notes ?? "");

  const url = normalizeUrl(link);
  const linkInvalid = link.trim() !== "" && !url;
  const shownCompany = companyTouched ? company : company || (url ? companyFromUrl(url) ?? "" : "");
  const shownChannel = channel || guessChannel(url);
  const followUp = followDays === "0" ? undefined : addDays(appliedOn || today, Number(followDays));
  const canSave = Boolean(role.trim() || shownCompany.trim()) && !linkInvalid && Boolean(appliedOn);
  const resumes = [...new Set(db.applications.map((a) => a.resumeVersion).filter((v): v is string => Boolean(v)))];
  const duplicate = db.applications.find(
    (a) => a.id !== from?.id && shownCompany.trim() && a.company.trim().toLowerCase() === shownCompany.trim().toLowerCase() && (!role.trim() || !a.role || a.role.trim().toLowerCase() === role.trim().toLowerCase()),
  );

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!canSave) return;
    const details = {
      role: role.trim(),
      company: shownCompany.trim(),
      url,
      appliedDate: appliedOn,
      channel: shownChannel || undefined,
      resumeVersion: resume.trim() || undefined,
      nextFollowUp: followUp,
      notes: notes.trim() || undefined,
      remindAt: undefined,
      remindedAt: undefined,
    };
    const appliedAt = appliedOn === today ? nowIso() : new Date(`${appliedOn}T12:00`).toISOString();
    const next = from
      ? { ...withStatus(from, "applied", today), ...details, history: [...from.history.filter((h) => h.status !== "applied"), { status: "applied" as const, at: appliedAt }] }
      : newApp({ ...details, status: "applied", source: "manual", history: [{ status: "applied", at: appliedAt }] });
    await upsert("applications", next);
    toast(`${from ? "Marked as applied" : "Application logged"}${followUp ? ` · follow up ${fmtDate(followUp, { month: "short", day: "numeric" })}` : ""}`);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/30 p-4 pt-[8vh] backdrop-blur-[2px]" onClick={onClose}>
      <form onSubmit={save} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.key === "Escape" && onClose()} className="w-full max-w-lg rounded-3xl bg-surface p-6 shadow-xl animate-in">
        <div className="mb-5 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-ink">{from ? "Mark as applied" : "Log an application"}</h2>
            <p className="text-sm text-muted">{from ? "Confirm the details — Daymark will track follow-ups from here." : "For applications that didn't send a confirmation email."}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1 text-muted hover:bg-sunken"><X size={18} /></button>
        </div>
        <div className="grid gap-3">
          <Label text="Job link (optional)">
            <div className="relative">
              <Link2 size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
              <Input autoFocus={!from} className={cx("pl-8", linkInvalid && "border-danger")} placeholder="Paste the job posting URL" value={link} onChange={(e) => setLink(e.target.value)} />
            </div>
          </Label>
          <div className="grid gap-3 sm:grid-cols-2">
            <Label text="Role"><Input placeholder="e.g. Product Manager" value={role} onChange={(e) => setRole(e.target.value)} /></Label>
            <Label text="Company"><Input placeholder="e.g. Acme" value={shownCompany} onChange={(e) => { setCompany(e.target.value); setCompanyTouched(true); }} /></Label>
          </div>
          {duplicate && <p className="-mt-1 rounded-xl bg-warn-soft px-3 py-2 text-xs text-warn">Already on your board: {duplicate.role || "Untitled role"} at {duplicate.company} ({duplicate.status}). Saving adds a second card.</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            <Label text="Applied on"><Input autoFocus={Boolean(from)} type="date" max={today} value={appliedOn} onChange={(e) => setAppliedOn(e.target.value)} /></Label>
            <Label text="Applied via"><Select value={shownChannel} onChange={(e) => setChannel(e.target.value)} options={[{ value: "", label: "Choose…" }, ...CHANNELS.map((c) => ({ value: c, label: c }))]} /></Label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Label text="Resume version">
              <Input list="dm-resumes" placeholder="e.g. PM-v3" value={resume} onChange={(e) => setResume(e.target.value)} />
              <datalist id="dm-resumes">{resumes.map((r) => <option key={r} value={r} />)}</datalist>
            </Label>
            <Label text="Follow up">
              <Select value={followDays} onChange={(e) => setFollowDays(e.target.value)} options={[...new Set([3, 5, 7, 10, 14, db.settings.followUpDays])].sort((a, b) => a - b).map((d) => ({ value: String(d), label: `After ${d} days` })).concat({ value: "0", label: "Don't remind me" })} />
            </Label>
          </div>
          {followUp && <div className="-mt-1 flex items-center gap-1.5 text-xs text-muted"><Bell size={12} className="text-accent" /> If you hear nothing, Daymark nudges you on {fmtDate(followUp, { weekday: "short", month: "short", day: "numeric" })}.</div>}
          <Label text="Notes (optional)"><Textarea placeholder="Contact person, salary range, what you highlighted…" value={notes} onChange={(e) => setNotes(e.target.value)} /></Label>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={!canSave}><Send size={14} /> {from ? "Mark as applied" : "Log application"}</Button>
        </div>
      </form>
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
  const { db, today, upsert, remove } = useDB();
  const { toast } = useAppUI();
  const [editing, setEditing] = useState<Application | null>(null);
  const [saving, setSaving] = useState(() => new URLSearchParams(window.location.search).has("save"));
  const [logging, setLogging] = useState<{ from?: Application } | null>(() => (new URLSearchParams(window.location.search).has("log") ? {} : null));
  const [dragId, setDragId] = useState<string | null>(null);
  const [overCol, setOverCol] = useState<string | null>(null);
  const funnel = careerFunnel(db);

  function moveTo(app: Application, colId: string) {
    const col = COLUMNS.find((c) => c.id === colId);
    if (!col || col.statuses.includes(app.status)) return;
    if (colId === "applied" && app.status === "saved") return setLogging({ from: app });
    const status: AppStatus = colId === "closed" ? (app.status === "saved" ? "withdrawn" : "rejected") : col.statuses[0];
    const next = withStatus(app, status, today);
    void upsert("applications", status === "saved" ? next : { ...next, remindAt: app.remindedAt ? app.remindAt : undefined });
    toast(`Moved to ${colId === "closed" ? `Closed (${status})` : col.label}`);
  }
  const weekApps = appsSubmittedIn(db, startOfWeek(today), today).length;
  const followUps = notifications(db, today).filter((n) => n.id.startsWith("fu-"));

  return (
    <>
      <PageHeader
        eyebrow="Pipeline"
        title="Career & income"
        subtitle="Applications, interviews and follow-ups. Capture jobs from the browser extension or paste employer emails."
        actions={
          <div className="flex gap-2">
            <Button onClick={() => setSaving(true)}><Bookmark size={14} /> Save a job</Button>
            <Button variant="primary" onClick={() => setLogging({})}><Plus size={14} /> Log application</Button>
          </div>
        }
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
              <div
                key={col.id}
                onDragOver={(e) => {
                  if (!dragId) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  if (overCol !== col.id) setOverCol(col.id);
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) setOverCol(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const app = db.applications.find((x) => x.id === e.dataTransfer.getData("text/plain"));
                  setDragId(null);
                  setOverCol(null);
                  if (app) moveTo(app, col.id);
                }}
                className={cx("rounded-3xl bg-surface-2 p-2.5 transition-colors", dragId && overCol === col.id && "bg-accent-soft ring-2 ring-accent/50")}
              >
                <div className="mb-2.5 flex items-center justify-between px-1">
                  {col.id === "closed" ? <StatusPill tone="neutral">Closed</StatusPill> : <AppStatusPill status={col.statuses[0]} />}
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold text-muted">{apps.length}</span>
                    {(col.id === "saved" || col.id === "applied") && (
                      <button onClick={() => (col.id === "saved" ? setSaving(true) : setLogging({}))} aria-label={col.id === "saved" ? "Save a job for later" : "Log an application"} title={col.id === "saved" ? "Save a job for later" : "Log an application"} className="grid h-6 w-6 place-items-center rounded-lg bg-accent text-accent-fg hover:brightness-110"><Plus size={14} /></button>
                    )}
                  </div>
                </div>
                <div className="space-y-2">
                  {apps.length === 0 && col.id !== "saved" && col.id !== "applied" && <div className="rounded-2xl border border-dashed border-line py-4 text-center text-[11px] text-faint">{dragId ? "Drop here" : "Empty"}</div>}
                  {apps.map((a) => {
                    const sig = appSignal(a, today, db.settings.followUpDays);
                    const applyLate = col.id === "saved" && a.applyBy && a.applyBy < today;
                    return (
                      <div
                        key={a.id}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData("text/plain", a.id);
                          e.dataTransfer.effectAllowed = "move";
                          setDragId(a.id);
                        }}
                        onDragEnd={() => {
                          setDragId(null);
                          setOverCol(null);
                        }}
                        onClick={() => setEditing(a)}
                        className={cx("group relative cursor-grab rounded-2xl border border-line bg-surface p-3 shadow-card transition-colors hover:border-accent active:cursor-grabbing", dragId === a.id && "opacity-40")}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-sm font-medium leading-tight text-ink">{a.role || "Untitled role"}</div>
                            <div className="truncate text-xs text-muted">{a.company}</div>
                          </div>
                          <div className="flex shrink-0 items-center gap-0.5">
                            {a.url && <a href={a.url} target="_blank" rel="noreferrer" aria-label="Open job posting" title="Open job posting" onClick={(e) => e.stopPropagation()} className="rounded p-0.5 text-faint hover:text-accent"><ExternalLink size={13} /></a>}
                            <button
                              aria-label="Remove application"
                              title="Remove"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (confirm(`Remove ${a.role || "this application"}${a.company ? ` at ${a.company}` : ""}?`)) {
                                  remove("applications", a.id);
                                  toast("Application removed");
                                }
                              }}
                              className="rounded p-0.5 text-faint opacity-0 transition-opacity hover:text-danger focus:opacity-100 group-hover:opacity-100"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                        <div className="mt-2.5"><StageStepper app={a} /></div>
                        <div className="mt-2 flex flex-wrap items-center gap-1">
                          {col.id === "closed" && <AppStatusPill status={a.status} />}
                          {col.id === "saved" && a.applyBy && <Badge tone={applyLate ? "danger" : "warn"}>Apply by {fmtDate(a.applyBy, { month: "short", day: "numeric" })}</Badge>}
                          {a.remindAt && !a.remindedAt && a.status === "saved" && <span className="inline-flex items-center gap-1 text-[10px] text-muted"><Bell size={10} /> {describeReminder(a.remindAt, today)}</span>}
                          {sig && <Badge tone={sig.tone}>{sig.label}</Badge>}
                          {a.source === "gmail" && <Badge tone="info"><Mail size={10} /> Gmail</Badge>}
                          {a.source !== "gmail" && a.channel && col.id !== "saved" && <span className="text-[10px] text-faint">via {a.channel}</span>}
                          {a.resumeVersion && <span className="text-[10px] text-faint">{a.resumeVersion}</span>}
                        </div>
                        {["screening", "interview", "offer"].includes(a.status) && (() => {
                          const prep = db.interviewPreps.find((p) => p.applicationId === a.id);
                          return (
                            <Link href={prep ? `/interview?id=${prep.id}` : `/interview?app=${a.id}`} onClick={(e) => e.stopPropagation()} className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl bg-accent-soft py-1.5 text-xs font-medium text-accent hover:brightness-95">
                              <Mic size={12} /> {prep ? `Prep · ${readiness(prep).pct}% ready` : "Prepare for interview"}
                            </Link>
                          );
                        })()}
                        {col.id === "saved" && (
                          <button onClick={(e) => { e.stopPropagation(); setLogging({ from: a }); }} className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl bg-accent-soft py-1.5 text-xs font-medium text-accent hover:brightness-95"><Send size={12} /> Mark applied</button>
                        )}
                      </div>
                    );
                  })}
                  {(col.id === "saved" || col.id === "applied") && (
                    <button onClick={() => (col.id === "saved" ? setSaving(true) : setLogging({}))} className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-line py-3 text-xs font-medium text-muted transition-colors hover:border-accent hover:text-accent">
                      <Plus size={13} /> {col.id === "saved" ? "Save a job" : dragId ? "Drop a saved job here" : "Log an application"}
                    </button>
                  )}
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
      {saving && <SavedJobDialog onClose={() => setSaving(false)} />}
      {logging && <AppliedDialog key={logging.from?.id ?? "new"} from={logging.from} onClose={() => setLogging(null)} />}
    </>
  );
}
