"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Briefcase, CalendarClock, Check, ChevronDown, CirclePlay, Download, ExternalLink, Lightbulb, LoaderCircle, MessagesSquare, Mic, Plus, RotateCcw, Sparkles, Star, Target, Trash2, Wand2, X } from "lucide-react";
import { useAppUI } from "@/components/AppUI";
import { MockInterview, type MockSettings } from "@/components/MockInterview";
import { RecordAnswer, RecordingItem, canTranscribe, fmtSec, useTranscribePref } from "@/components/Recorder";
import { RichEditor } from "@/components/RichEditor";
import { useDB } from "@/components/StoreProvider";
import { Badge, Button, Card, Chip, Empty, Input, Label, PageHeader, Ring, Segmented, Select, Textarea, cx } from "@/components/ui";
import { toLocalInput } from "@/lib/career";
import { nowIso, uid } from "@/lib/dates";
import { CATEGORY_META, analyzeJobPost, fitCheck, generateQuestions, readiness, suggestedQuestionsToAsk } from "@/lib/interview";
import type { Application, InterviewPrep, MockSession, PrepQuestion, QuestionCategory, QuestionStatus } from "@/lib/types";

/* ---------- helpers ---------- */

function usePrepSaver(id: string) {
  const { db, upsert } = useDB();
  const latest = useRef(db);
  useEffect(() => {
    latest.current = db;
  }, [db]);
  return (patch: (p: InterviewPrep) => Partial<InterviewPrep>) => {
    const p = latest.current.interviewPreps.find((x) => x.id === id);
    if (p) return upsert("interviewPreps", { ...p, ...patch(p), updatedAt: nowIso() });
  };
}

function countdown(iso: string | undefined, nowMs: number): { label: string; tone: "danger" | "warn" | "info" | "neutral" } | null {
  if (!iso) return null;
  const ms = Date.parse(iso) - nowMs;
  if (ms < -3 * 3600_000) return { label: `was ${new Date(iso).toLocaleDateString([], { month: "short", day: "numeric" })}`, tone: "neutral" };
  if (ms < 0) return { label: "happening now", tone: "danger" };
  const h = ms / 3600_000;
  if (h < 24) return { label: `in ${Math.max(1, Math.round(h))}h`, tone: "danger" };
  const d = Math.round(h / 24);
  return { label: `in ${d} day${d === 1 ? "" : "s"}`, tone: d <= 3 ? "warn" : "info" };
}

const STATUS_META: Record<QuestionStatus, { label: string; tone: "neutral" | "warn" | "success" }> = {
  todo: { label: "To do", tone: "neutral" },
  drafted: { label: "Drafted", tone: "warn" },
  confident: { label: "Confident", tone: "success" },
};

const STAR_TEMPLATE = "Situation: \nTask: \nAction: \nResult: ";

function buildPrep(input: { company: string; role: string; jobUrl?: string; jobPost: string; background?: string; interviewAt?: string; applicationId?: string }): InterviewPrep {
  const analysis = analyzeJobPost(input.jobPost, input.role);
  const now = nowIso();
  const role = input.role || analysis.title || "";
  return { id: uid(), ...input, role, analysis, questions: generateQuestions({ company: input.company, role }, analysis), mocks: [], createdAt: now, updatedAt: now };
}

/* ---------- new prep ---------- */

function NewPrepDialog({ fromApp, onClose, onCreated }: { fromApp?: Application; onClose: () => void; onCreated: (id: string, prep: InterviewPrep) => void }) {
  const { db, upsert } = useDB();
  const [appId, setAppId] = useState(fromApp?.id ?? "");
  const app = db.applications.find((a) => a.id === appId);
  const [company, setCompany] = useState(fromApp?.company ?? "");
  const [role, setRole] = useState(fromApp?.role ?? "");
  const [jobUrl, setJobUrl] = useState(fromApp?.url ?? "");
  const [jobPost, setJobPost] = useState(fromApp?.notes ?? "");
  const [interviewAt, setInterviewAt] = useState(fromApp?.interviewAt ?? "");
  const [background, setBackground] = useState(() => db.interviewPreps.find((p) => p.background)?.background ?? "");
  const [importing, setImporting] = useState(false);
  const [msg, setMsg] = useState("");

  function pickApp(id: string) {
    setAppId(id);
    const a = db.applications.find((x) => x.id === id);
    if (!a) return;
    setCompany(a.company);
    setRole(a.role);
    if (a.url) setJobUrl(a.url);
    if (a.interviewAt) setInterviewAt(a.interviewAt);
  }

  async function importPost() {
    if (!jobUrl.trim()) return;
    setImporting(true);
    setMsg("");
    try {
      const res = await fetch("/api/interview/fetch", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: jobUrl.trim() }) });
      const data = (await res.json()) as { text?: string; title?: string; company?: string; error?: string };
      if (!res.ok || !data.text) throw new Error(data.error ?? "Import failed");
      setJobPost(data.text);
      if (!role && data.title) setRole(data.title);
      if (!company && data.company) setCompany(data.company);
      setMsg(`Imported ${data.text.length.toLocaleString()} characters — check it looks right.`);
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setImporting(false);
    }
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!jobPost.trim() && !role.trim()) return;
    const prep = buildPrep({ company: company.trim(), role: role.trim(), jobUrl: jobUrl.trim() || undefined, jobPost: jobPost.trim(), background: background.trim() || undefined, interviewAt: interviewAt || undefined, applicationId: appId || undefined });
    await upsert("interviewPreps", prep);
    onCreated(prep.id, prep);
  }

  const appOptions = db.applications.filter((a) => !["rejected", "withdrawn"].includes(a.status)).sort((a, b) => (b.interviewAt ?? b.updatedAt).localeCompare(a.interviewAt ?? a.updatedAt));

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/30 p-4 pt-[6vh] backdrop-blur-[2px]" onClick={onClose}>
      <form onSubmit={create} onClick={(e) => e.stopPropagation()} className="w-full max-w-2xl rounded-3xl bg-surface p-6 shadow-xl animate-in">
        <div className="mb-5 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-ink">Prepare for an interview</h2>
            <p className="text-sm text-muted">Paste the job post. Daymark analyses it on your device and builds a question plan.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1 text-muted hover:bg-sunken"><X size={18} /></button>
        </div>
        <div className="grid gap-3">
          {appOptions.length > 0 && (
            <Label text="From an application (optional)">
              <Select value={appId} onChange={(e) => pickApp(e.target.value)} options={[{ value: "", label: "— Not linked —" }, ...appOptions.map((a) => ({ value: a.id, label: `${a.role || "Untitled role"} · ${a.company || "Unknown"} (${a.status})` }))]} />
            </Label>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Label text="Company"><Input value={company} onChange={(e) => setCompany(e.target.value)} placeholder="e.g. Acme" /></Label>
            <Label text="Role"><Input value={role} onChange={(e) => setRole(e.target.value)} placeholder="e.g. Senior Product Manager" /></Label>
          </div>
          <Label text="Job post link">
            <div className="flex gap-2">
              <Input value={jobUrl} onChange={(e) => setJobUrl(e.target.value)} placeholder="https://…" />
              <Button type="button" onClick={() => void importPost()} disabled={!jobUrl.trim() || importing}>{importing ? <LoaderCircle size={14} className="animate-spin" /> : <Download size={14} />} Import</Button>
            </div>
          </Label>
          {msg && <p className="-mt-1 text-xs text-muted">{msg}</p>}
          <Label text="Job description">
            <Textarea className="min-h-48 font-[inherit]" value={jobPost} onChange={(e) => setJobPost(e.target.value)} placeholder="Paste the full job post: responsibilities, requirements, nice-to-haves…" />
          </Label>
          <div className="grid gap-3 sm:grid-cols-[14rem_minmax(0,1fr)]">
            <Label text="Interview date & time"><Input type="datetime-local" value={toLocalInput(interviewAt)} onChange={(e) => setInterviewAt(e.target.value ? new Date(e.target.value).toISOString() : "")} /></Label>
            <Label text="Your background (optional, stays on this PC)">
              <Textarea className="min-h-10" value={background} onChange={(e) => setBackground(e.target.value)} placeholder="Paste your CV summary or skills — used to spot gaps" />
            </Label>
          </div>
          {app && app.interviewAt !== interviewAt && interviewAt && <p className="text-xs text-muted">The interview time will also be saved on your career board.</p>}
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={!jobPost.trim() && !role.trim()}><Sparkles size={14} /> Build my prep</Button>
        </div>
      </form>
    </div>
  );
}

/* ---------- question card ---------- */

function QuestionCard({ q, open, onToggle, onChange, onDelete }: { q: PrepQuestion; open: boolean; onToggle: () => void; onChange: (patch: Partial<PrepQuestion>) => void; onDelete: () => void }) {
  const meta = CATEGORY_META[q.category];
  const [answer, setAnswer] = useState(q.answer ?? "");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const changeRef = useRef(onChange);
  useEffect(() => {
    changeRef.current = onChange;
  });
  const saveAnswer = (v: string) => {
    setAnswer(v);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => changeRef.current({ answer: v || undefined, status: q.status === "todo" && v.trim().length > 30 ? "drafted" : q.status }), 600);
  };

  return (
    <div className={cx("rounded-2xl border bg-surface transition-colors", open ? "border-accent/50 shadow-card" : "border-line hover:border-accent/30")}>
      <button onClick={onToggle} className="flex w-full items-start gap-3 p-4 text-left">
        <span className={cx("mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border-2", q.status === "confident" ? "border-success bg-success text-white" : q.status === "drafted" ? "border-warn" : "border-line")}>
          {q.status === "confident" && <Check size={11} strokeWidth={3} />}
          {q.status === "drafted" && <span className="h-2 w-2 rounded-full bg-warn" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium leading-snug text-ink">{q.text}</span>
          <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <Badge tone={meta.tone}>{meta.label}</Badge>
            {q.recordings.length > 0 && <span className="inline-flex items-center gap-1 text-xs text-muted"><Mic size={11} /> {q.recordings.length} practice{q.recordings.length === 1 ? "" : "s"}</span>}
            {q.answer && !open && <span className="truncate text-xs text-faint">· {q.answer.replace(/\n/g, " ").slice(0, 70)}</span>}
          </span>
        </span>
        <ChevronDown size={16} className={cx("mt-1 shrink-0 text-faint transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="space-y-4 border-t border-line px-4 pb-4 pt-3">
          {q.why && <p className="flex gap-2 text-sm text-muted"><Target size={14} className="mt-0.5 shrink-0 text-accent" /> {q.why}</p>}
          {q.tips && q.tips.length > 0 && (
            <div className="rounded-xl bg-accent-soft/60 p-3">
              <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-accent"><Lightbulb size={12} /> How to answer</div>
              <ul className="list-disc space-y-0.5 pl-5 text-sm text-ink-2">{q.tips.map((t) => <li key={t}>{t.replace(/\*(.+?)\*/g, "$1")}</li>)}</ul>
            </div>
          )}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs font-medium text-muted">Your answer notes</span>
              {!answer && q.category !== "closing" && <button onClick={() => saveAnswer(STAR_TEMPLATE)} className="text-xs text-accent hover:underline">Use STAR template</button>}
            </div>
            <Textarea className="min-h-28" value={answer} onChange={(e) => saveAnswer(e.target.value)} placeholder="Key points, a story, numbers to mention…" />
          </div>
          <div className="space-y-2">
            <div className="text-xs font-medium text-muted">Practise out loud</div>
            <RecordAnswer limitSec={150} onSaved={(r) => onChange({ recordings: [r, ...q.recordings], status: q.status === "todo" ? "drafted" : q.status })} />
            {q.recordings.map((r) => <RecordingItem key={r.id} rec={r} onDelete={() => onChange({ recordings: q.recordings.filter((x) => x.id !== r.id) })} />)}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
            <Segmented value={q.status} onChange={(status) => onChange({ status })} options={(Object.keys(STATUS_META) as QuestionStatus[]).map((s) => ({ value: s, label: STATUS_META[s].label }))} />
            <button onClick={() => confirm("Remove this question?") && onDelete()} className="flex items-center gap-1 text-xs text-faint hover:text-danger"><Trash2 size={12} /> Remove</button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- prep detail ---------- */

type Tab = "overview" | "questions" | "mock" | "notes" | "post";

function Overview({ prep, onTab }: { prep: InterviewPrep; onTab: (t: Tab) => void }) {
  const a = prep.analysis;
  const r = readiness(prep);
  const fit = a && prep.background ? fitCheck(a, prep.background) : null;
  const maxW = Math.max(1, ...(a?.skills.map((s) => s.weight) ?? [1]));
  const next: { text: string; tab: Tab }[] = [];
  const openers = prep.questions.filter((q) => ["opener", "motivation"].includes(q.category) && q.status === "todo").length;
  if (openers) next.push({ text: `Draft your opener and motivation answers (${openers} left)`, tab: "questions" });
  const beh = prep.questions.filter((q) => q.category === "behavioral" && q.status === "todo").length;
  if (beh) next.push({ text: `Prepare STAR stories for ${beh} behavioural question${beh === 1 ? "" : "s"}`, tab: "questions" });
  if (!prep.questions.some((q) => q.recordings.length)) next.push({ text: "Record yourself answering at least three questions", tab: "questions" });
  if (prep.mocks.length === 0) next.push({ text: "Run a full mock interview", tab: "mock" });
  if (!prep.notes) next.push({ text: "Research the company: product, customers, recent news", tab: "notes" });
  if (fit && fit.missing.length) next.push({ text: `Prepare how you'd address gaps: ${fit.missing.slice(0, 3).map((s) => s.name).join(", ")}`, tab: "questions" });

  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <Card className="lg:col-span-2" title="What to do next" icon={<Target size={16} />}>
        {next.length === 0 ? <Empty>You&rsquo;re well prepared. Do one more mock the day before.</Empty> : (
          <ul className="space-y-1.5">
            {next.map((n) => (
              <li key={n.text}><button onClick={() => onTab(n.tab)} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm text-ink-2 hover:bg-surface-2"><span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />{n.text}<span className="ml-auto text-xs text-accent">Go →</span></button></li>
            ))}
          </ul>
        )}
      </Card>
      <Card title="Readiness">
        <div className="flex items-center gap-5">
          <Ring value={r.pct} size={104} stroke={9} tone={r.pct >= 75 ? "success" : r.pct >= 40 ? "warn" : "accent"}><span className="text-2xl font-semibold">{r.pct}%</span></Ring>
          <div className="space-y-1 text-sm">
            <div><span className="font-semibold text-success">{r.confident}</span> <span className="text-muted">confident</span></div>
            <div><span className="font-semibold text-warn">{r.drafted}</span> <span className="text-muted">drafted</span></div>
            <div><span className="font-semibold text-ink">{r.practised}</span> <span className="text-muted">practised aloud</span></div>
            <div><span className="font-semibold text-ink">{prep.mocks.length}</span> <span className="text-muted">mock interviews</span></div>
          </div>
        </div>
      </Card>

      {a && (
        <>
          <Card title="What they're looking for" className="lg:col-span-2">
            <div className="mb-4 flex flex-wrap gap-1.5">
              <Badge tone="accent">{a.family}</Badge>
              <Badge tone="info">{a.seniority}</Badge>
              {a.themes.map((t) => <Badge key={t}>{t}</Badge>)}
            </div>
            {a.skills.length > 0 ? (
              <div className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
                {a.skills.slice(0, 12).map((s) => {
                  const have = fit?.matched.some((m) => m.name === s.name);
                  return (
                    <div key={s.name} className="flex items-center gap-2 text-sm">
                      <span className={cx("w-36 truncate", fit && !have ? "text-danger" : "text-ink-2")}>{s.name}</span>
                      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-sunken"><span className="block h-full rounded-full bg-accent" style={{ width: `${(s.weight / maxW) * 100}%` }} /></span>
                      {fit && <span className="w-4 text-xs">{have ? "✓" : "–"}</span>}
                    </div>
                  );
                })}
              </div>
            ) : <Empty>No specific skills detected — paste the full job post for better analysis.</Empty>}
            {fit && <p className="mt-4 rounded-xl bg-surface-2 p-3 text-sm text-ink-2">Your background covers about <strong>{fit.score}%</strong> of the emphasised skills.{fit.missing.length > 0 && <> Have an honest answer ready for: {fit.missing.slice(0, 4).map((s) => s.name).join(", ")}.</>}</p>}
          </Card>
          <Card title="Questions to ask them" icon={<MessagesSquare size={16} />}>
            <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink-2">{suggestedQuestionsToAsk(prep, a).map((q) => <li key={q}>{q}</li>)}</ul>
          </Card>
          {(a.responsibilities.length > 0 || a.requirements.length > 0) && (
            <Card title="From the job post" className="lg:col-span-3">
              <div className="grid gap-6 md:grid-cols-3">
                {[["Responsibilities", a.responsibilities], ["Requirements", a.requirements], ["Nice to have", a.niceToHave]].map(([label, items]) => (items as string[]).length > 0 && (
                  <div key={label as string}>
                    <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">{label as string}</div>
                    <ul className="space-y-1.5 text-sm text-ink-2">{(items as string[]).map((i) => <li key={i} className="flex gap-2"><span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-faint" />{i}</li>)}</ul>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}

function Questions({ prep }: { prep: InterviewPrep }) {
  const save = usePrepSaver(prep.id);
  const { toast } = useAppUI();
  const [cat, setCat] = useState<QuestionCategory | "all">("all");
  const [status, setStatus] = useState<QuestionStatus | "all">("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [ai, setAi] = useState<{ llm: boolean } | null>(null);
  const [aiBusy, setAiBusy] = useState(false);

  useEffect(() => {
    fetch("/api/assistant").then((r) => r.json()).then((d: { llm: boolean }) => setAi(d)).catch(() => setAi({ llm: false }));
  }, []);

  const cats = [...new Set(prep.questions.map((q) => q.category))];
  const list = prep.questions.filter((q) => (cat === "all" || q.category === cat) && (status === "all" || q.status === status));
  const patchQ = (id: string, patch: Partial<PrepQuestion>) => save((p) => ({ questions: p.questions.map((q) => (q.id === id ? { ...q, ...patch } : q)) }));

  function addCustom(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.trim()) return;
    const q: PrepQuestion = { id: uid(), text: draft.trim(), category: "custom", status: "todo", recordings: [] };
    void save((p) => ({ questions: [q, ...p.questions] }));
    setDraft("");
    setOpenId(q.id);
  }

  function regenerate() {
    if (!prep.jobPost.trim()) return;
    const analysis = analyzeJobPost(prep.jobPost, prep.role);
    const fresh = generateQuestions(prep, analysis);
    const keep = prep.questions.filter((q) => q.category === "custom" || q.answer || q.recordings.length || q.status !== "todo");
    const merged = [...keep, ...fresh.filter((f) => !keep.some((k) => k.text === f.text))];
    void save(() => ({ analysis, questions: merged }));
    toast(`Refreshed — kept ${keep.length} you'd worked on`);
  }

  async function aiMore() {
    if (!confirm("Send the job post text (only the post, company and role) to your configured AI provider to suggest more questions?")) return;
    setAiBusy(true);
    try {
      const res = await fetch("/api/interview/ai", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ company: prep.company, role: prep.role, jobPost: prep.jobPost, existing: prep.questions.map((q) => q.text) }) });
      const data = (await res.json()) as { questions?: { text: string; category: QuestionCategory; why?: string; tips?: string[] }[]; error?: string };
      if (!res.ok || !data.questions) throw new Error(data.error ?? "AI request failed");
      const add = data.questions.filter((q) => !prep.questions.some((x) => x.text === q.text)).map((q): PrepQuestion => ({ id: uid(), text: q.text, category: q.category, why: q.why ? `AI: ${q.why}` : "Suggested by AI", tips: q.tips, status: "todo", recordings: [] }));
      await save((p) => ({ questions: [...p.questions, ...add] }));
      toast(`Added ${add.length} AI questions`);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setAiBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-1.5">
        <Chip active={cat === "all"} onClick={() => setCat("all")}>All {prep.questions.length}</Chip>
        {cats.map((c) => <Chip key={c} active={cat === c} onClick={() => setCat(c)}>{CATEGORY_META[c].label} {prep.questions.filter((q) => q.category === c).length}</Chip>)}
        <span className="ml-auto flex items-center gap-2">
          <Select className="h-9 w-auto" value={status} onChange={(e) => setStatus(e.target.value as QuestionStatus | "all")} options={[{ value: "all", label: "Any status" }, { value: "todo", label: "To do" }, { value: "drafted", label: "Drafted" }, { value: "confident", label: "Confident" }]} />
          <Button variant="ghost" size="sm" onClick={regenerate} disabled={!prep.jobPost.trim()} title="Re-read the job post and add any new questions"><RotateCcw size={14} /> Refresh</Button>
          {ai?.llm && <Button variant="soft" size="sm" onClick={() => void aiMore()} disabled={aiBusy}>{aiBusy ? <LoaderCircle size={14} className="animate-spin" /> : <Wand2 size={14} />} More with AI</Button>}
        </span>
      </div>
      <form onSubmit={addCustom} className="flex gap-2">
        <Input placeholder="Add your own question — e.g. one a recruiter mentioned" value={draft} onChange={(e) => setDraft(e.target.value)} />
        <Button type="submit" disabled={!draft.trim()}><Plus size={14} /> Add</Button>
      </form>
      {list.length === 0 ? <Empty>No questions match.</Empty> : (
        <div className="space-y-2">
          {list.map((q) => <QuestionCard key={q.id} q={q} open={openId === q.id} onToggle={() => setOpenId(openId === q.id ? null : q.id)} onChange={(patch) => void patchQ(q.id, patch)} onDelete={() => void save((p) => ({ questions: p.questions.filter((x) => x.id !== q.id) }))} />)}
        </div>
      )}
    </div>
  );
}

function Mocks({ prep }: { prep: InterviewPrep }) {
  const save = usePrepSaver(prep.id);
  const { toast } = useAppUI();
  const [transcribe, setTranscribe] = useTranscribePref();
  const [count, setCount] = useState("6");
  const [pool, setPool] = useState<"mixed" | "weak" | "behavioral" | "technical">("weak");
  const [kind, setKind] = useState<"audio" | "video">("audio");
  const [thinkSec, setThinkSec] = useState("15");
  const [limit, setLimit] = useState("120");
  const [speak, setSpeak] = useState(true);
  const [running, setRunning] = useState<PrepQuestion[] | null>(null);
  const [openMock, setOpenMock] = useState<string | null>(null);

  function start() {
    const base = prep.questions.filter((q) => (pool === "behavioral" ? q.category === "behavioral" : pool === "technical" ? ["technical", "role"].includes(q.category) : pool === "weak" ? q.status !== "confident" : true));
    const source = base.length ? base : prep.questions;
    const opener = pool !== "technical" ? source.find((q) => q.category === "opener") : undefined;
    const closing = source.find((q) => q.category === "closing");
    const middle = source.filter((q) => q !== opener && q !== closing).map((q) => ({ q, r: Math.random() })).sort((a, b) => a.r - b.r).map((x) => x.q);
    const n = Math.max(1, Number(count));
    const picked = [...(opener ? [opener] : []), ...middle].slice(0, closing ? n - 1 : n);
    if (closing && n > 2) picked.push(closing);
    setRunning(picked);
  }

  function finish(s: MockSession) {
    void save((p) => ({
      mocks: [s, ...p.mocks],
      questions: p.questions.map((q) => {
        const a = s.answers.find((x) => x.questionId === q.id);
        if (!a) return q;
        const status: QuestionStatus = a.rating && a.rating >= 4 ? "confident" : q.status === "todo" && a.recording ? "drafted" : q.status;
        return { ...q, status, recordings: a.recording ? [a.recording, ...q.recordings] : q.recordings };
      }),
    }));
    setRunning(null);
    toast("Mock interview saved");
  }

  const settings: MockSettings = { kind, transcribe, thinkSec: Number(thinkSec), limitSec: Number(limit), speak };

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
      <Card title="Start a mock interview" icon={<CirclePlay size={16} />}>
        <div className="grid gap-3">
          <div className="grid grid-cols-2 gap-3">
            <Label text="Questions"><Select value={count} onChange={(e) => setCount(e.target.value)} options={["3", "5", "6", "8", "10", "12"].map((v) => ({ value: v, label: `${v} questions` }))} /></Label>
            <Label text="Focus"><Select value={pool} onChange={(e) => setPool(e.target.value as typeof pool)} options={[{ value: "weak", label: "Not confident yet" }, { value: "mixed", label: "Everything" }, { value: "behavioral", label: "Behavioural" }, { value: "technical", label: "Skills & role" }]} /></Label>
            <Label text="Think time"><Select value={thinkSec} onChange={(e) => setThinkSec(e.target.value)} options={[{ value: "0", label: "None" }, { value: "10", label: "10 seconds" }, { value: "15", label: "15 seconds" }, { value: "30", label: "30 seconds" }]} /></Label>
            <Label text="Answer length"><Select value={limit} onChange={(e) => setLimit(e.target.value)} options={[{ value: "60", label: "~1 minute" }, { value: "120", label: "~2 minutes" }, { value: "180", label: "~3 minutes" }]} /></Label>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Segmented value={kind} onChange={setKind} options={[{ value: "audio", label: <span className="flex items-center gap-1.5"><Mic size={13} /> Voice</span> }, { value: "video", label: <span className="flex items-center gap-1.5"><CirclePlay size={13} /> Camera</span> }]} />
            <label className="flex items-center gap-1.5 text-sm text-ink-2"><input type="checkbox" checked={speak} onChange={(e) => setSpeak(e.target.checked)} className="accent-[var(--accent)]" /> Read questions aloud</label>
            {canTranscribe() && <label className="flex items-center gap-1.5 text-sm text-ink-2" title="Uses your browser's speech service (Chrome sends audio to Google). Enables pace, filler-word and STAR feedback."><input type="checkbox" checked={transcribe} onChange={(e) => setTranscribe(e.target.checked)} className="accent-[var(--accent)]" /> Transcript & feedback</label>}
          </div>
          <Button variant="primary" size="lg" onClick={start} disabled={!prep.questions.length}><CirclePlay size={16} /> Start mock interview</Button>
          <p className="text-xs text-muted">Recordings are saved on this PC only. Answers rated 4–5 stars mark the question as confident.</p>
        </div>
      </Card>
      <Card title={`History (${prep.mocks.length})`}>
        {prep.mocks.length === 0 ? <Empty>Your mock interviews will appear here, with recordings to replay.</Empty> : (
          <div className="space-y-2">
            {prep.mocks.map((m) => {
              const rated = m.answers.filter((a) => a.rating);
              const avg = rated.length ? rated.reduce((s, a) => s + (a.rating ?? 0), 0) / rated.length : 0;
              const total = m.answers.reduce((s, a) => s + a.durationSec, 0);
              return (
                <div key={m.id} className="rounded-2xl border border-line">
                  <button onClick={() => setOpenMock(openMock === m.id ? null : m.id)} className="flex w-full items-center gap-3 p-3 text-left">
                    <span className="text-sm font-medium text-ink">{new Date(m.at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}</span>
                    <span className="text-xs text-muted">{m.answers.length} questions · {fmtSec(total)}</span>
                    {avg > 0 && <span className="ml-auto flex items-center gap-0.5 text-xs text-ink-2"><Star size={12} className="fill-amber-400 text-amber-400" /> {avg.toFixed(1)}</span>}
                    <ChevronDown size={15} className={cx("text-faint", avg <= 0 && "ml-auto", openMock === m.id && "rotate-180")} />
                  </button>
                  {openMock === m.id && (
                    <div className="space-y-3 border-t border-line p-3">
                      {m.answers.map((a) => {
                        const q = prep.questions.find((x) => x.id === a.questionId);
                        return (
                          <div key={a.questionId}>
                            <div className="mb-1 flex items-center gap-2 text-sm font-medium text-ink">{q?.text ?? "Removed question"}{a.rating ? <span className="ml-auto text-xs text-amber-500">{"★".repeat(a.rating)}</span> : null}</div>
                            {a.recording ? <RecordingItem rec={a.recording} /> : <div className="text-xs text-muted">Skipped</div>}
                            {a.note && <p className="mt-1 text-xs text-ink-2">Note: {a.note}</p>}
                          </div>
                        );
                      })}
                      <button onClick={() => confirm("Delete this mock interview? Recordings stay on the questions.") && void save((p) => ({ mocks: p.mocks.filter((x) => x.id !== m.id) }))} className="flex items-center gap-1 text-xs text-faint hover:text-danger"><Trash2 size={12} /> Delete session</button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>
      {running && <MockInterview company={prep.company} questions={running} settings={settings} onFinish={finish} onClose={() => setRunning(null)} />}
    </div>
  );
}

function PrepDetail({ prep, now }: { prep: InterviewPrep; now: number }) {
  const save = usePrepSaver(prep.id);
  const { remove } = useDB();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>(() => {
    const t = new URLSearchParams(window.location.search).get("tab");
    return t && ["overview", "questions", "mock", "notes", "post"].includes(t) ? (t as Tab) : "overview";
  });
  const [post, setPost] = useState(prep.jobPost);
  const [editingMeta, setEditingMeta] = useState(false);
  const cd = countdown(prep.interviewAt, now);
  const r = readiness(prep);
  const notesTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });

  return (
    <>
      <div className="mb-5">
        <Link href="/interview" className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"><ArrowLeft size={14} /> All interview preps</Link>
        <div className="flex flex-wrap items-start gap-4">
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">{prep.company || "Interview prep"}</div>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight text-ink">{prep.role || "Untitled role"}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
              {prep.interviewAt ? <span className="inline-flex items-center gap-1.5"><CalendarClock size={14} /> {new Date(prep.interviewAt).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</span> : <button onClick={() => setEditingMeta(true)} className="inline-flex items-center gap-1.5 text-accent hover:underline"><CalendarClock size={14} /> Add interview time</button>}
              {cd && <Badge tone={cd.tone}>{cd.label}</Badge>}
              {prep.jobUrl && <a href={prep.jobUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-accent hover:underline"><ExternalLink size={13} /> Job post</a>}
              <span>· {r.pct}% ready</span>
              <button onClick={() => setEditingMeta(!editingMeta)} className="text-xs text-faint hover:text-ink">Edit details</button>
            </div>
          </div>
          <Button variant="primary" onClick={() => setTab("mock")}><CirclePlay size={15} /> Mock interview</Button>
        </div>
        {editingMeta && (
          <div className="mt-4 grid gap-3 rounded-2xl border border-line bg-surface p-4 sm:grid-cols-4">
            <Label text="Company"><Input defaultValue={prep.company} onBlur={(e) => void save(() => ({ company: e.target.value.trim() }))} /></Label>
            <Label text="Role"><Input defaultValue={prep.role} onBlur={(e) => void save(() => ({ role: e.target.value.trim() }))} /></Label>
            <Label text="Interview"><Input type="datetime-local" defaultValue={toLocalInput(prep.interviewAt)} onChange={(e) => void save(() => ({ interviewAt: e.target.value ? new Date(e.target.value).toISOString() : undefined }))} /></Label>
            <Label text="Job link"><Input defaultValue={prep.jobUrl ?? ""} onBlur={(e) => void save(() => ({ jobUrl: e.target.value.trim() || undefined }))} /></Label>
            <Label text="Your background (for the fit check)" className="sm:col-span-4"><Textarea defaultValue={prep.background ?? ""} onBlur={(e) => void save(() => ({ background: e.target.value.trim() || undefined }))} /></Label>
            <div className="flex justify-between sm:col-span-4">
              <Button variant="danger" size="sm" onClick={() => { if (confirm("Delete this interview prep and its recordings list?")) { void remove("interviewPreps", prep.id); router.push("/interview"); } }}><Trash2 size={13} /> Delete prep</Button>
              <Button size="sm" variant="primary" onClick={() => setEditingMeta(false)}>Done</Button>
            </div>
          </div>
        )}
      </div>

      <Segmented
        className="mb-5"
        value={tab}
        onChange={setTab}
        options={[
          { value: "overview", label: "Overview" },
          { value: "questions", label: `Questions ${prep.questions.length}` },
          { value: "mock", label: "Mock interviews" },
          { value: "notes", label: "Research notes" },
          { value: "post", label: "Job post" },
        ]}
      />

      {tab === "overview" && <Overview prep={prep} onTab={setTab} />}
      {tab === "questions" && <Questions prep={prep} />}
      {tab === "mock" && <Mocks prep={prep} />}
      {tab === "notes" && (
        <RichEditor
          value={prep.notes ?? ""}
          minHeight={360}
          placeholder="Company research, people you'll meet, products, recent news, your stories…"
          onChange={(html) => {
            if (notesTimer.current) clearTimeout(notesTimer.current);
            notesTimer.current = setTimeout(() => void saveRef.current(() => ({ notes: html || undefined })), 700);
          }}
        />
      )}
      {tab === "post" && (
        <Card>
          <Textarea className="min-h-96" value={post} onChange={(e) => setPost(e.target.value)} placeholder="Paste the job post here" />
          <div className="mt-3 flex justify-end gap-2">
            <Button variant="primary" disabled={post === prep.jobPost} onClick={async () => { await save(() => ({ jobPost: post, analysis: analyzeJobPost(post, prep.role) })); setTab("overview"); }}>Save & re-analyse</Button>
          </div>
        </Card>
      )}
    </>
  );
}

/* ---------- list ---------- */

export default function InterviewPage() {
  return (
    <Suspense>
      <InterviewInner />
    </Suspense>
  );
}

function InterviewInner() {
  const { db, upsert } = useDB();
  const params = useSearchParams();
  const router = useRouter();
  const [now] = useState(() => Date.now());
  const id = params.get("id");
  const fromAppId = params.get("app");
  const fromApp = fromAppId ? db.applications.find((a) => a.id === fromAppId) : undefined;
  const existingForApp = fromApp ? db.interviewPreps.find((p) => p.applicationId === fromApp.id) : undefined;
  const [creating, setCreating] = useState(Boolean(fromApp && !existingForApp));

  useEffect(() => {
    if (existingForApp && !id) router.replace(`/interview?id=${existingForApp.id}`);
  }, [existingForApp, id, router]);

  const prep = id ? db.interviewPreps.find((p) => p.id === id) : undefined;
  if (prep) return <PrepDetail key={prep.id} prep={prep} now={now} />;

  const preps = [...db.interviewPreps].sort((a, b) => {
    const fa = a.interviewAt && Date.parse(a.interviewAt) > now - 86_400_000;
    const fb = b.interviewAt && Date.parse(b.interviewAt) > now - 86_400_000;
    if (fa && fb) return a.interviewAt!.localeCompare(b.interviewAt!);
    if (fa !== fb) return fa ? -1 : 1;
    return b.updatedAt.localeCompare(a.updatedAt);
  });
  const suggestions = db.applications.filter((a) => ["interview", "screening"].includes(a.status) && !db.interviewPreps.some((p) => p.applicationId === a.id));

  return (
    <>
      <PageHeader
        eyebrow="Career"
        title="Interview prep"
        subtitle="Turn a job post into a question plan, rehearse your answers out loud and run mock interviews."
        actions={<Button variant="primary" onClick={() => setCreating(true)}><Plus size={14} /> New prep</Button>}
      />

      {suggestions.length > 0 && (
        <Card tone="mint" className="mb-5" title="Interviews without a prep yet" icon={<Briefcase size={16} />}>
          <div className="flex flex-wrap gap-2">
            {suggestions.map((a) => (
              <button key={a.id} onClick={() => router.push(`/interview?app=${a.id}`)} className="flex items-center gap-2 rounded-2xl bg-surface px-3 py-2 text-left text-sm shadow-card hover:ring-2 hover:ring-accent/40">
                <span><span className="font-medium text-ink">{a.role || "Untitled role"}</span><span className="text-muted"> · {a.company}</span></span>
                {a.interviewAt && <Badge tone="warn">{new Date(a.interviewAt).toLocaleDateString([], { month: "short", day: "numeric" })}</Badge>}
                <span className="text-xs font-medium text-accent">Prepare →</span>
              </button>
            ))}
          </div>
        </Card>
      )}

      {preps.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-line px-6 py-16 text-center">
          <div className="text-4xl">🎤</div>
          <div className="mt-3 font-medium text-ink">No interview preps yet</div>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted">Paste a job post and Daymark suggests the questions it&rsquo;s likely to raise, the skills to emphasise and questions to ask back.</p>
          <Button className="mt-4" variant="primary" onClick={() => setCreating(true)}><Plus size={14} /> New prep</Button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {preps.map((p) => {
            const r = readiness(p);
            const cd = countdown(p.interviewAt, now);
            return (
              <Link key={p.id} href={`/interview?id=${p.id}`} className="group rounded-3xl bg-surface p-5 shadow-card transition-all hover:-translate-y-0.5 hover:ring-2 hover:ring-accent/30">
                <div className="flex items-start gap-4">
                  <Ring value={r.pct} size={64} stroke={6} tone={r.pct >= 75 ? "success" : r.pct >= 40 ? "warn" : "accent"}><span className="text-sm font-semibold">{r.pct}%</span></Ring>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-semibold uppercase tracking-wider text-muted">{p.company || "—"}</div>
                    <div className="mt-0.5 font-semibold leading-snug text-ink">{p.role || "Untitled role"}</div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {cd && <Badge tone={cd.tone}><CalendarClock size={10} /> {cd.label}</Badge>}
                      {p.analysis && <Badge>{p.analysis.seniority} {p.analysis.family.toLowerCase()}</Badge>}
                    </div>
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2 border-t border-line pt-3 text-center text-xs text-muted">
                  <div><div className="text-base font-semibold text-ink">{r.confident}/{r.total}</div>confident</div>
                  <div><div className="text-base font-semibold text-ink">{r.practised}</div>practised</div>
                  <div><div className="text-base font-semibold text-ink">{p.mocks.length}</div>mocks</div>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {creating && (
        <NewPrepDialog
          fromApp={fromApp}
          onClose={() => { setCreating(false); if (fromAppId) router.replace("/interview"); }}
          onCreated={(newId, linked) => {
            setCreating(false);
            const app = linked.applicationId ? db.applications.find((a) => a.id === linked.applicationId) : undefined;
            if (app && linked.interviewAt && app.interviewAt !== linked.interviewAt) void upsert("applications", { ...app, interviewAt: linked.interviewAt, updatedAt: nowIso() });
            router.push(`/interview?id=${newId}`);
          }}
        />
      )}
    </>
  );
}
