"use client";

import { useState } from "react";
import { NotebookPen } from "lucide-react";
import { useAppUI } from "./AppUI";
import { useFocus } from "./FocusProvider";
import { RichEditor } from "./RichEditor";
import { useDB } from "./StoreProvider";
import { Button, Input, Select, Textarea, cx } from "./ui";
import { fmtMin, nowIso, todayStr, uid } from "@/lib/dates";
import { isEmptyHtml } from "@/lib/notes";
import type { Application, NoteEntry, SessionOutcome } from "@/lib/types";

const OUTCOMES: { id: SessionOutcome; label: string; tone: string }[] = [
  { id: "completed", label: "Completed", tone: "border-success bg-success-soft text-success" },
  { id: "partial", label: "Partially", tone: "border-warn bg-warn-soft text-warn" },
  { id: "blocked", label: "Blocked", tone: "border-danger bg-danger-soft text-danger" },
];

/** The single question asked after every focus session, plus suggested record updates. */
export function SessionWrapUp() {
  const { finished, clearFinished } = useFocus();
  const { db, upsert } = useDB();
  const { toast } = useAppUI();
  const [outcome, setOutcome] = useState<SessionOutcome>("completed");
  const [note, setNote] = useState("");
  const [markTask, setMarkTask] = useState(true);
  const [appliedIds, setAppliedIds] = useState<string[]>([]);
  const [courseProgress, setCourseProgress] = useState<string>("");
  const [notesHtml, setNotesHtml] = useState("");
  const [noteCourseId, setNoteCourseId] = useState<string | null>(null);

  if (!finished) return null;
  const actualMin = Math.max(1, Math.round(((finished.pausedAt ?? finished.startedAt) - finished.startedAt - finished.pausedMs) / 60_000));
  const task = db.tasks.find((t) => t.id === finished.taskId);
  const course = db.courses.find((c) => c.id === finished.courseId);
  const learning = Boolean(course) || finished.area === "learning";
  const notesCourse = db.courses.find((c) => c.id === (noteCourseId ?? finished.courseId ?? ""));
  const courseOptions = db.courses.filter((c) => c.status !== "done" || c.id === finished.courseId);
  const saved = finished.area === "career" ? db.applications.filter((a) => a.status === "saved").slice(0, 8) : [];

  async function save() {
    if (!finished) return;
    const end = new Date(finished.startedAt + actualMin * 60_000 + finished.pausedMs).toISOString();
    const sessionId = uid();
    await upsert("sessions", {
      id: sessionId,
      start: new Date(finished.startedAt).toISOString(),
      end,
      plannedMin: finished.plannedMin,
      actualMin,
      taskId: finished.taskId,
      goalId: finished.goalId ?? task?.goalId ?? course?.goalId,
      courseId: finished.courseId,
      area: finished.area,
      label: finished.label.trim() || "Focus session",
      outcome,
      note: note || undefined,
      distractions: finished.distractions,
    });
    if (task && markTask) {
      const status = outcome === "completed" ? "done" : outcome;
      await upsert("tasks", { ...task, status, completedAt: status === "done" ? nowIso() : task.completedAt });
    }
    if (appliedIds.length) {
      const now = nowIso();
      const updated: Application[] = db.applications
        .filter((a) => appliedIds.includes(a.id))
        .map((a) => ({ ...a, status: "applied", appliedDate: todayStr(), updatedAt: now, history: [...a.history, { status: "applied", at: now }] }));
      await upsert("applications", updated);
    }
    const entry: NoteEntry | null = notesCourse && !isEmptyHtml(notesHtml) ? { id: uid(), date: todayStr(), html: notesHtml, createdAt: nowIso(), sessionId, minutes: actualMin } : null;
    if (course) {
      const p = courseProgress === "" ? course.progress : Math.max(0, Math.min(100, Number(courseProgress)));
      const noteEntries = entry && notesCourse?.id === course.id ? [...(course.noteEntries ?? []), entry] : course.noteEntries;
      await upsert("courses", { ...course, minutes: course.minutes + actualMin, progress: p, status: p >= 100 ? "done" : "active", noteEntries, updatedAt: nowIso() });
    }
    if (entry && notesCourse && notesCourse.id !== course?.id) {
      await upsert("courses", { ...notesCourse, noteEntries: [...(notesCourse.noteEntries ?? []), entry], updatedAt: nowIso() });
    }
    if (entry) toast(`Notes saved to "${notesCourse!.title}"`);
    setNotesHtml("");
    setNoteCourseId(null);
    setNote("");
    setAppliedIds([]);
    setCourseProgress("");
    setOutcome("completed");
    clearFinished();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/30 p-4 sm:items-center">
      <div className={cx("w-full rounded-3xl bg-surface p-6 shadow-xl", learning ? "max-w-2xl" : "max-w-md")}>
        <div className="text-xs uppercase tracking-wide text-muted">Session ended · {fmtMin(actualMin)} of {fmtMin(finished.plannedMin)}</div>
        <h2 className="mt-1 text-xl font-semibold">What did you accomplish?</h2>
        <p className="text-sm text-muted">{finished.label || "Focus session"}</p>

        <div className="mt-4 grid grid-cols-3 gap-2">
          {OUTCOMES.map((o) => (
            <button key={o.id} onClick={() => setOutcome(o.id)} className={cx("rounded-lg border-2 px-2 py-2 text-sm font-medium", outcome === o.id ? o.tone : "border-line text-muted")}>
              {o.label}
            </button>
          ))}
        </div>

        <Textarea className="mt-3" placeholder={outcome === "blocked" ? "What blocked you?" : "Optional: one line on what you produced"} value={note} onChange={(e) => setNote(e.target.value)} />

        {learning && courseOptions.length > 0 && (
          <div className="mt-4">
            <div className="mb-1.5 flex flex-wrap items-center gap-2 text-sm font-medium text-ink">
              <NotebookPen size={15} className="text-accent" /> Session notes
              <span className="text-xs font-normal text-muted">saved to</span>
              <Select
                className="h-8 w-auto max-w-64 py-0 text-xs"
                value={notesCourse?.id ?? ""}
                onChange={(e) => setNoteCourseId(e.target.value)}
                options={[...(notesCourse ? [] : [{ value: "", label: "Choose a course…" }]), ...courseOptions.map((c) => ({ value: c.id, label: c.title }))]}
              />
              <span className="text-xs font-normal text-muted">with today&rsquo;s date</span>
            </div>
            <RichEditor value="" onChange={setNotesHtml} minHeight={140} placeholder="What did you learn? Key ideas, screenshots, questions to revisit…" />
          </div>
        )}

        {task && (
          <label className="mt-3 flex items-center gap-2 text-sm text-ink-2">
            <input type="checkbox" checked={markTask} onChange={(e) => setMarkTask(e.target.checked)} />
            Update task &ldquo;{task.title}&rdquo; to {outcome === "completed" ? "done" : outcome}
          </label>
        )}

        {saved.length > 0 && (
          <div className="mt-3">
            <div className="text-xs font-medium text-muted">Did you apply to any saved jobs?</div>
            <div className="mt-1 max-h-36 space-y-1 overflow-auto">
              {saved.map((a) => (
                <label key={a.id} className="flex items-center gap-2 text-sm text-ink-2">
                  <input type="checkbox" checked={appliedIds.includes(a.id)} onChange={(e) => setAppliedIds((ids) => (e.target.checked ? [...ids, a.id] : ids.filter((i) => i !== a.id)))} />
                  {a.role} · {a.company}
                </label>
              ))}
            </div>
          </div>
        )}

        {course && (
          <label className="mt-3 block text-sm text-ink-2">
            Course progress now (currently {course.progress}%)
            <Input type="number" min={0} max={100} value={courseProgress} onChange={(e) => setCourseProgress(e.target.value)} placeholder={`${course.progress}`} />
          </label>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={clearFinished}>Discard</Button>
          <Button variant="primary" onClick={save}>Save session</Button>
        </div>
      </div>
    </div>
  );
}
