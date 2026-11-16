"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight, ExternalLink, Hammer, NotebookPen, Plus, Trash2 } from "lucide-react";
import { CourseNotebook, NoteHtml } from "@/components/CourseNotebook";
import { htmlToText, isEmptyHtml, toHtml } from "@/lib/notes";
import { COURSE_STATUS_META, CourseStatusPill, appliedHealth, courseIdleDays } from "@/components/status";
import { useDB } from "@/components/StoreProvider";
import { useGoalOptions } from "@/components/tasks";
import { Badge, Button, Card, Chip, Empty, Input, Label, PageHeader, Progress, Select, Stat, Textarea } from "@/components/ui";
import { fmtDate, fmtMin, nowIso, uid } from "@/lib/dates";
import { LEARNING_CATEGORIES, type Course, type LearningCategory } from "@/lib/types";

/** Share of learning time spent applying knowledge, weighted by produced outputs. */
function applicationScore(c: Course) {
  const total = c.minutes + c.practiceMinutes;
  const practice = total ? c.practiceMinutes / total : 0;
  const assignments = c.assignmentsTotal ? c.assignmentsDone / c.assignmentsTotal : 0;
  return Math.min(100, Math.round(practice * 50 + assignments * 20 + Math.min(c.outputs.length, 3) * 10));
}

function CourseCard({ course, onOpenNotes }: { course: Course; onOpenNotes: (tab: "notebook" | "entries") => void }) {
  const { today, upsert, remove } = useDB();
  const goalOptions = useGoalOptions();
  const [open, setOpen] = useState(false);
  const [outputTitle, setOutputTitle] = useState("");
  const [outputUrl, setOutputUrl] = useState("");
  const [skill, setSkill] = useState("");
  const save = (patch: Partial<Course>) => upsert("courses", { ...course, ...patch, updatedAt: nowIso() });
  const score = applicationScore(course);
  const health = appliedHealth(course);
  const idle = courseIdleDays(course, today);
  const stalled = course.status === "active" && idle >= 10;
  const lastEntry = [...(course.noteEntries ?? [])].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))[0];

  return (
    <div className="rounded-3xl border border-line bg-surface p-5 shadow-card">
      <div className="flex items-start gap-2">
        <button aria-label={open ? "Collapse" : "Expand"} onClick={() => setOpen(!open)} className="mt-0.5 text-muted">{open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}</button>
        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
            <CourseStatusPill status={course.status} />
            {health && <Badge tone={health.tone}>{health.label}</Badge>}
            {stalled && <Badge tone="warn">No progress in {idle}d</Badge>}
            <Badge>{course.category}</Badge>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-medium text-ink">{course.title}</span>
            {course.url && <a href={course.url} target="_blank" rel="noreferrer" aria-label="Open course" className="text-faint hover:text-accent"><ExternalLink size={13} /></a>}
          </div>
          <div className="text-xs text-muted">{course.provider} · {fmtMin(course.minutes)} learning · {fmtMin(course.practiceMinutes)} practice · {course.outputs.length} outputs</div>
          <div className="mt-2 grid grid-cols-2 gap-4">
            <div>
              <div className="flex justify-between text-[11px] text-muted"><span>Progress</span><span>{course.progress}%</span></div>
              <Progress value={course.progress} />
            </div>
            <div>
              <div className="flex justify-between text-[11px] text-muted"><span>Applied skill</span><span>{score}%</span></div>
              <Progress value={score} tone={score >= 50 ? "success" : score >= 25 ? "warn" : "danger"} />
            </div>
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <Button size="sm" variant="soft" onClick={() => onOpenNotes("notebook")}><NotebookPen size={13} /> Notes</Button>
          <Button size="sm" onClick={() => save({ practiceMinutes: course.practiceMinutes + 30, status: course.status === "planned" ? "active" : course.status })}><Hammer size={12} /> +30m practice</Button>
        </div>
      </div>
      {lastEntry && (
        <button onClick={() => onOpenNotes("entries")} className="mt-3 flex w-full items-center gap-2 rounded-xl bg-surface-2 px-3 py-2 text-left text-xs text-muted hover:text-ink">
          <NotebookPen size={12} className="shrink-0" />
          <span className="shrink-0 font-medium">{fmtDate(lastEntry.date, { month: "short", day: "numeric" })}</span>
          <span className="truncate">{htmlToText(lastEntry.html)}</span>
        </button>
      )}

      {open && (
        <div className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
          <Label text="Progress %"><Input type="number" min={0} max={100} value={course.progress} onChange={(e) => { const p = Math.max(0, Math.min(100, Number(e.target.value))); save({ progress: p, status: p >= 100 ? "done" : course.status === "planned" && p > 0 ? "active" : course.status }); }} /></Label>
          <Label text="Status"><Select value={course.status} onChange={(e) => save({ status: e.target.value as Course["status"] })} options={(Object.keys(COURSE_STATUS_META) as Course["status"][]).map((s) => ({ value: s, label: COURSE_STATUS_META[s].label }))} /></Label>
          <Label text="Learning minutes"><Input type="number" value={course.minutes} onChange={(e) => save({ minutes: Number(e.target.value) })} /></Label>
          <Label text="Practice minutes"><Input type="number" value={course.practiceMinutes} onChange={(e) => save({ practiceMinutes: Number(e.target.value) })} /></Label>
          <Label text="Assignments done / total">
            <div className="flex gap-2">
              <Input type="number" value={course.assignmentsDone} onChange={(e) => save({ assignmentsDone: Number(e.target.value) })} />
              <Input type="number" value={course.assignmentsTotal} onChange={(e) => save({ assignmentsTotal: Number(e.target.value) })} />
            </div>
          </Label>
          <Label text="Supports goal"><Select value={course.goalId ?? ""} onChange={(e) => save({ goalId: e.target.value || undefined })} options={goalOptions} /></Label>
          <div className="sm:col-span-2">
            <div className="mb-1 flex items-center justify-between">
              <span className="text-xs font-medium text-muted">Notes</span>
              <span className="flex gap-1.5">
                <Button size="sm" variant="ghost" onClick={() => onOpenNotes("entries")}>Dated notes ({course.noteEntries?.length ?? 0})</Button>
                <Button size="sm" variant="soft" onClick={() => onOpenNotes("notebook")}><NotebookPen size={13} /> Open notebook</Button>
              </span>
            </div>
            <button onClick={() => onOpenNotes("notebook")} className="block max-h-40 w-full overflow-hidden rounded-2xl border border-line bg-surface-2 p-4 text-left [mask-image:linear-gradient(to_bottom,black_70%,transparent)] hover:border-accent/50">
              {isEmptyHtml(toHtml(course.notes)) ? <span className="text-sm text-faint">Empty notebook — click to start writing. Paste screenshots, highlight, add checklists.</span> : <NoteHtml html={toHtml(course.notes)} className="text-sm" />}
            </button>
          </div>
          <Label text="Key takeaways" className="sm:col-span-2"><Textarea defaultValue={course.takeaways} onBlur={(e) => e.target.value !== course.takeaways && save({ takeaways: e.target.value })} /></Label>

          <div>
            <div className="mb-1 text-xs font-medium text-muted">Skills acquired</div>
            <div className="mb-2 flex flex-wrap gap-1">
              {course.skills.map((s) => (
                <button key={s} onClick={() => save({ skills: course.skills.filter((x) => x !== s) })} className="rounded-full bg-success-soft px-2 py-0.5 text-xs text-success hover:line-through">{s}</button>
              ))}
            </div>
            <form onSubmit={(e) => { e.preventDefault(); if (skill.trim()) { save({ skills: [...new Set([...course.skills, skill.trim()])] }); setSkill(""); } }} className="flex gap-2">
              <Input placeholder="e.g. Prompt evaluation" value={skill} onChange={(e) => setSkill(e.target.value)} />
              <Button type="submit">Add</Button>
            </form>
          </div>

          <div>
            <div className="mb-1 text-xs font-medium text-muted">Portfolio outputs (what you built)</div>
            {course.outputs.map((o) => (
              <div key={o.id} className="flex items-center justify-between text-sm">
                <span>{o.url ? <a className="text-accent hover:underline" href={o.url} target="_blank" rel="noreferrer">{o.title}</a> : o.title} <span className="text-xs text-muted">{o.date}</span></span>
                <button onClick={() => save({ outputs: course.outputs.filter((x) => x.id !== o.id) })} className="text-faint hover:text-danger"><Trash2 size={12} /></button>
              </div>
            ))}
            <form onSubmit={(e) => { e.preventDefault(); if (outputTitle.trim()) { save({ outputs: [...course.outputs, { id: uid(), title: outputTitle.trim(), url: outputUrl || undefined, date: today }] }); setOutputTitle(""); setOutputUrl(""); } }} className="mt-1 grid gap-2">
              <Input placeholder="e.g. RAG demo app on GitHub" value={outputTitle} onChange={(e) => setOutputTitle(e.target.value)} />
              <div className="flex gap-2"><Input placeholder="Link (optional)" value={outputUrl} onChange={(e) => setOutputUrl(e.target.value)} /><Button type="submit">Add</Button></div>
            </form>
          </div>

          <div className="sm:col-span-2 flex justify-end">
            <Button variant="danger" onClick={() => confirm(`Delete "${course.title}"?`) && remove("courses", course.id)}><Trash2 size={14} /> Delete course</Button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function LearningPage() {
  const { db, upsert } = useDB();
  const [filter, setFilter] = useState<LearningCategory | "all">("all");
  const [statusFilter, setStatusFilter] = useState<Course["status"] | "all">("all");
  const [notebook, setNotebook] = useState<{ id: string; tab: "notebook" | "entries" } | null>(() => {
    const q = new URLSearchParams(window.location.search);
    const id = q.get("notes");
    return id ? { id, tab: q.get("tab") === "notebook" ? "notebook" : "entries" } : null;
  });
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [provider, setProvider] = useState("");
  const [category, setCategory] = useState<LearningCategory>("AI");
  const [url, setUrl] = useState("");

  const order: Course["status"][] = ["active", "planned", "paused", "done"];
  const courses = db.courses
    .filter((c) => (filter === "all" || c.category === filter) && (statusFilter === "all" || c.status === statusFilter))
    .sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status) || b.updatedAt.localeCompare(a.updatedAt));
  const totals = db.courses.reduce((t, c) => ({ learn: t.learn + c.minutes, practice: t.practice + c.practiceMinutes, outputs: t.outputs + c.outputs.length }), { learn: 0, practice: 0, outputs: 0 });
  const skills = [...new Set(db.courses.flatMap((c) => c.skills))];

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    const now = nowIso();
    await upsert("courses", { id: uid(), title: title.trim(), provider, category, url: url || undefined, progress: 0, minutes: 0, practiceMinutes: 0, notes: "", takeaways: "", skills: [], outputs: [], assignmentsDone: 0, assignmentsTotal: 0, status: "active", createdAt: now, updatedAt: now });
    setTitle(""); setProvider(""); setUrl(""); setAdding(false);
  }

  return (
    <>
      <PageHeader
        eyebrow="Growth"
        title="Learning & skills"
        subtitle="Watching ten lessons is not the same as building something. Track what you consume and what you produce."
        actions={<Button variant="primary" onClick={() => setAdding(true)}><Plus size={14} /> Add course</Button>}
      />

      <div className="mb-5 grid gap-5 sm:grid-cols-4">
        <Card><Stat label="Learning time" value={fmtMin(totals.learn)} /></Card>
        <Card><Stat label="Practice time" value={fmtMin(totals.practice)} sub={totals.learn + totals.practice ? `${Math.round((totals.practice / (totals.learn + totals.practice)) * 100)}% of total` : undefined} /></Card>
        <Card><Stat label="Portfolio outputs" value={totals.outputs} /></Card>
        <Card><Stat label="Skills" value={skills.length} sub={skills.slice(0, 3).join(", ")} /></Card>
      </div>

      {adding && (
        <Card className="mb-5" title="New course">
          <form onSubmit={add} className="grid gap-3 sm:grid-cols-4">
            <Label text="Course" className="sm:col-span-2"><Input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} /></Label>
            <Label text="Provider"><Input value={provider} onChange={(e) => setProvider(e.target.value)} placeholder="Coursera, DeepLearning.AI…" /></Label>
            <Label text="Category"><Select value={category} onChange={(e) => setCategory(e.target.value as LearningCategory)} options={LEARNING_CATEGORIES.map((c) => ({ value: c, label: c }))} /></Label>
            <Label text="Link" className="sm:col-span-3"><Input value={url} onChange={(e) => setUrl(e.target.value)} /></Label>
            <div className="flex items-end justify-end gap-2"><Button type="button" variant="ghost" onClick={() => setAdding(false)}>Cancel</Button><Button type="submit" variant="primary">Add</Button></div>
          </form>
        </Card>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-1.5">
        {(["all", ...LEARNING_CATEGORIES] as const).map((c) => (
          <Chip key={c} active={filter === c} onClick={() => setFilter(c)}>
            {c === "all" ? "All" : c} <span className="opacity-60">{c === "all" ? db.courses.length : db.courses.filter((x) => x.category === c).length}</span>
          </Chip>
        ))}
        <Select className="ml-auto h-8 w-40 py-0 text-xs" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as Course["status"] | "all")} options={[{ value: "all", label: "Any status" }, ...order.map((s) => ({ value: s, label: COURSE_STATUS_META[s].label }))]} />
      </div>

      <div className="space-y-3">
        {courses.length === 0 ? <Empty>No courses yet. Add one, or capture a course page with the browser extension.</Empty> : courses.map((c) => <CourseCard key={c.id} course={c} onOpenNotes={(tab) => setNotebook({ id: c.id, tab })} />)}
      </div>

      {notebook && (
        <CourseNotebook
          key={notebook.id}
          courseId={notebook.id}
          initialTab={notebook.tab}
          onClose={() => {
            setNotebook(null);
            if (window.location.search) window.history.replaceState(null, "", "/learning");
          }}
        />
      )}
    </>
  );
}
