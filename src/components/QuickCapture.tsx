"use client";

import { useState } from "react";
import { BookOpen, Briefcase, CalendarPlus, CheckSquare, HeartPulse, Sparkles } from "lucide-react";
import { useAppUI } from "./AppUI";
import { useDB } from "./StoreProvider";
import { useGoalOptions } from "./tasks";
import { Kbd, Select, cx } from "./ui";
import { newApp } from "@/lib/career";
import { describeDraft, parseCapture, type CaptureKind } from "@/lib/capture";
import { guessKind, normalizeDomain } from "@/lib/classify";
import { nowIso, uid } from "@/lib/dates";
import { habitsDueOn } from "@/lib/engine";

const KINDS: { id: CaptureKind; label: string; icon: typeof CheckSquare }[] = [
  { id: "task", label: "Task", icon: CheckSquare },
  { id: "event", label: "Event", icon: CalendarPlus },
  { id: "job", label: "Job", icon: Briefcase },
  { id: "course", label: "Course", icon: BookOpen },
  { id: "life", label: "Life log", icon: HeartPulse },
];

const EXAMPLES = ["Fix resume tomorrow 30m !", "Apply to Product Manager at Acme", "Interview with Globex fri 10am", "gym 45m", "slept 7h", "course: https://www.coursera.org/learn/ai-agents"];

/** Universal capture: one box for tasks, events, jobs, courses and life logs. Ctrl+K anywhere. */
export function QuickCapture() {
  const { capture, closeCapture, toast } = useAppUI();
  if (!capture.open) return null;
  return <CaptureDialog key={`${capture.text ?? ""}-${capture.kind ?? ""}`} initialText={capture.text ?? ""} initialKind={capture.kind} onClose={closeCapture} onSaved={toast} />;
}

function CaptureDialog({ initialText, initialKind, onClose, onSaved }: { initialText: string; initialKind?: CaptureKind; onClose: () => void; onSaved: (msg: string) => void }) {
  const { db, today, upsert } = useDB();
  const goalOptions = useGoalOptions();
  const [text, setText] = useState(initialText);
  const [forced, setForced] = useState<CaptureKind | undefined>(initialKind);
  const [goalId, setGoalId] = useState("");
  const draft = parseCapture(text, today, forced);

  async function save(keepOpen: boolean) {
    if (!text.trim()) return;
    const d = draft;
    const now = nowIso();
    let msg = "";
    if (d.kind === "task") {
      const goal = db.goals.find((g) => g.id === goalId);
      await upsert("tasks", { id: uid(), title: d.title, area: goal && d.area === "personal" ? goal.area : d.area, kind: guessKind(d.title), goalId: goalId || undefined, date: d.date, estimateMin: d.estimateMin, priority: d.priority, status: "todo", deferrals: 0, createdAt: now, source: d.url });
      msg = `Task added${d.date ? ` for ${d.date === today ? "today" : d.date}` : " to backlog"}`;
    } else if (d.kind === "event") {
      const start = new Date(`${d.date}T${d.time}:00`);
      await upsert("events", { id: uid(), title: d.title, start: start.toISOString(), end: new Date(start.getTime() + (d.estimateMin ?? 60) * 60_000).toISOString(), area: d.area, source: "manual" });
      msg = "Event added to your agenda";
    } else if (d.kind === "job") {
      await upsert("applications", newApp({ company: d.company || "Unknown company", role: d.role || d.title, url: d.url, source: "capture" }));
      msg = "Saved to your career pipeline";
    } else if (d.kind === "course") {
      await upsert("courses", { id: uid(), title: d.title, provider: d.url ? normalizeDomain(d.url) : "", category: /ai|llm|agent|gpt|mcp/i.test(d.title + (d.url ?? "")) ? "AI" : "Other", url: d.url, progress: 0, minutes: 0, practiceMinutes: 0, notes: "", takeaways: "", skills: [], outputs: [], assignmentsDone: 0, assignmentsTotal: 0, status: "planned", createdAt: now, updatedAt: now });
      msg = "Course added to Learning";
    } else {
      await upsert("lifeLogs", { id: uid(), area: d.lifeArea!, type: d.lifeType!, date: d.date ?? today, minutes: d.minutes, value: d.value, note: d.title, createdAt: now });
      const words = (d.lifeType ?? "").toLowerCase().split(" ");
      const habit = habitsDueOn(db, d.date ?? today).find((h) => h.area === d.lifeArea && (words.some((w) => w.length > 3 && h.title.toLowerCase().includes(w.slice(0, 5))) || (d.lifeType === "Workout" && /gym|workout/i.test(h.title))));
      if (habit && !db.habitLogs.some((l) => l.habitId === habit.id && l.date === (d.date ?? today) && l.done)) {
        await upsert("habitLogs", { id: uid(), habitId: habit.id, date: d.date ?? today, done: true });
        msg = `Logged and checked off "${habit.title}"`;
      } else msg = `${d.lifeType} logged`;
    }
    onSaved(msg);
    setText("");
    setForced(undefined);
    if (!keepOpen) onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/30 p-4 pt-[12vh] backdrop-blur-[2px]" onClick={onClose}>
      <div className="w-full max-w-xl overflow-hidden rounded-3xl border border-line bg-surface shadow-2xl animate-in" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 border-b border-line px-5 py-4">
          <Sparkles size={18} className="shrink-0 text-accent" />
          <input
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                save(e.shiftKey);
              }
              if (e.key === "Escape") onClose();
            }}
            placeholder="Capture anything… a task, a job, a workout, an appointment"
            className="w-full bg-transparent text-[15px] text-ink placeholder:text-faint focus:outline-none"
          />
        </div>

        <div className="space-y-4 px-5 py-4">
          <div className="flex flex-wrap gap-1.5">
            {KINDS.map(({ id, label, icon: Icon }) => (
              <button key={id} onClick={() => setForced(forced === id ? undefined : id)} className={cx("inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors", draft.kind === id ? "border-accent bg-accent-soft text-accent" : "border-line text-muted hover:text-ink")}>
                <Icon size={13} /> {label}
                {draft.kind === id && !forced && <span className="text-[10px] opacity-70">auto</span>}
              </button>
            ))}
          </div>

          {text.trim() ? (
            <div className="rounded-2xl bg-surface-2 px-4 py-3">
              <div className="text-sm font-medium text-ink">{draft.kind === "job" ? draft.role || draft.title : draft.title}</div>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {describeDraft(draft).map((p) => <span key={p} className="rounded-md bg-surface px-2 py-0.5 text-[11px] text-muted">{p}</span>)}
              </div>
              {draft.kind === "task" && <Select className="mt-3" value={goalId} onChange={(e) => setGoalId(e.target.value)} options={goalOptions} />}
            </div>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {EXAMPLES.map((ex) => <button key={ex} onClick={() => setText(ex)} className="rounded-lg bg-surface-2 px-2.5 py-1 text-xs text-muted hover:text-ink">{ex}</button>)}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-line bg-surface-2 px-5 py-2.5 text-[11px] text-muted">
          <span>Understands today, tomorrow, weekdays, 3pm, 45m, ! for priority</span>
          <span className="flex items-center gap-1.5"><Kbd>Enter</Kbd> save <Kbd>Shift+Enter</Kbd> save & next <Kbd>Esc</Kbd></span>
        </div>
      </div>
    </div>
  );
}
