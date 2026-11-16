"use client";

import { useState } from "react";
import { Coffee, Maximize2, Minus, Plus, Trash2 } from "lucide-react";
import { fmtClock, useFocus } from "@/components/FocusProvider";
import { useDB } from "@/components/StoreProvider";
import { AreaDot, Badge, Button, Card, Chip, Empty, Input, Label, PageHeader, Ring, Select, Stat, areaOptions } from "@/components/ui";
import { addDays, dateOf, fmtDate, fmtMin, fmtTime, startOfWeek } from "@/lib/dates";
import { focusMinutes, isOpen } from "@/lib/engine";
import type { Area } from "@/lib/types";

const PRESETS = [25, 30, 50, 90];

export default function FocusPage() {
  const { db, today, remove } = useDB();
  const { timer, elapsedMs, start, setImmersive } = useFocus();
  const [taskId, setTaskId] = useState("");
  const [courseId, setCourseId] = useState("");
  const [label, setLabel] = useState("");
  const [area, setArea] = useState<Area>("career");
  const [minutes, setMinutes] = useState(50);

  const openTasks = db.tasks.filter((t) => isOpen(t) && (!t.date || t.date <= addDays(today, 1)));
  const activeCourses = db.courses.filter((c) => c.status === "active" || c.status === "planned");

  function begin() {
    const task = db.tasks.find((t) => t.id === taskId);
    const course = db.courses.find((c) => c.id === courseId);
    start({
      mode: "focus",
      plannedMin: minutes,
      label: label || task?.title || (course ? `Study: ${course.title}` : ""),
      area: task?.area ?? (course ? "learning" : area),
      taskId: task?.id,
      goalId: task?.goalId ?? course?.goalId,
      courseId: course?.id,
    });
  }

  const weekStart = startOfWeek(today);
  const weekSessions = db.sessions.filter((s) => dateOf(s.start) >= weekStart);
  const planned = weekSessions.reduce((s, x) => s + x.plannedMin, 0);
  const actual = weekSessions.reduce((s, x) => s + x.actualMin, 0);
  const completed = weekSessions.filter((s) => s.outcome === "completed").length;
  const distractions = weekSessions.reduce((s, x) => s + x.distractions, 0);
  const history = [...db.sessions].sort((a, b) => b.start.localeCompare(a.start)).slice(0, 30);
  const todayMin = focusMinutes(db, today, today);

  return (
    <>
      <PageHeader eyebrow="Deep work" title="Focus" subtitle="Pick one thing, enter Focus Mode, and let everything else wait. Each session ends with one honest question." />

      <div className="grid gap-5 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          {timer ? (
            <div className="flex flex-col items-center gap-5 py-6 text-center">
              <Ring value={(elapsedMs / (timer.plannedMin * 60_000)) * 100} size={200} stroke={6} tone={timer.mode === "break" ? "success" : "accent"}>
                <div className="text-4xl font-light tabular-nums text-ink">{fmtClock(timer.plannedMin * 60_000 - elapsedMs)}</div>
                <div className="mt-1 text-xs uppercase tracking-[0.2em] text-muted">{timer.pausedAt ? "Paused" : timer.mode === "break" ? "Break" : "In progress"}</div>
              </Ring>
              <div className="text-sm text-ink-2">{timer.label || "No intent set"}</div>
              <Button variant="primary" size="lg" onClick={() => setImmersive(true)}><Maximize2 size={16} /> Return to Focus Mode</Button>
            </div>
          ) : (
            <div className="space-y-5">
              <div>
                <div className="mb-2 text-sm font-medium text-ink">Duration</div>
                <div className="flex flex-wrap items-center gap-2">
                  <button aria-label="Less" onClick={() => setMinutes(Math.max(5, minutes - 5))} className="flex h-10 w-10 items-center justify-center rounded-full bg-sunken text-ink hover:bg-line"><Minus size={16} /></button>
                  <div className="w-24 text-center"><span className="text-3xl font-semibold tabular-nums text-ink">{minutes}</span> <span className="text-sm text-muted">min</span></div>
                  <button aria-label="More" onClick={() => setMinutes(Math.min(240, minutes + 5))} className="flex h-10 w-10 items-center justify-center rounded-full bg-sunken text-ink hover:bg-line"><Plus size={16} /></button>
                  <div className="ml-2 flex gap-1.5">
                    {PRESETS.map((m) => <Chip key={m} active={minutes === m} onClick={() => setMinutes(m)}>{m}m</Chip>)}
                  </div>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Label text="Work on a task">
                  <Select value={taskId} onChange={(e) => { setTaskId(e.target.value); if (e.target.value) setCourseId(""); }} options={[{ value: "", label: "— none —" }, ...openTasks.map((t) => ({ value: t.id, label: t.title }))]} />
                </Label>
                <Label text="…or study a course">
                  <Select value={courseId} onChange={(e) => { setCourseId(e.target.value); if (e.target.value) setTaskId(""); }} options={[{ value: "", label: "— none —" }, ...activeCourses.map((c) => ({ value: c.id, label: c.title }))]} />
                </Label>
              </div>
              {!taskId && !courseId && (
                <div className="grid gap-3 sm:grid-cols-[1fr_11rem]">
                  <Label text="Intent"><Input placeholder="What is your intent?" value={label} onChange={(e) => setLabel(e.target.value)} /></Label>
                  <Label text="Area"><Select value={area} onChange={(e) => setArea(e.target.value as Area)} options={areaOptions} /></Label>
                </div>
              )}
              <div className="flex flex-wrap gap-2 pt-1">
                <Button variant="primary" size="lg" onClick={begin}><Maximize2 size={16} /> Enter Focus Mode</Button>
                <Button size="lg" onClick={() => start({ mode: "break", plannedMin: 5, label: "Short break", area: "personal" }, { immersive: false })}><Coffee size={15} /> 5 min break</Button>
                <Button size="lg" onClick={() => start({ mode: "break", plannedMin: 15, label: "Long break", area: "personal" }, { immersive: false })}>15 min</Button>
              </div>
              <p className="text-xs text-muted">Focus Mode goes full screen. Space pauses, D logs a distraction, Esc steps out without stopping the timer.</p>
            </div>
          )}
        </Card>

        <Card className="lg:col-span-2" title="This week">
          <div className="grid grid-cols-2 gap-4">
            <Stat label="Today" value={fmtMin(todayMin)} sub={`target ${fmtMin(db.settings.dailyFocusTargetMin)}`} />
            <Stat label="This week" value={fmtMin(actual)} sub={`${weekSessions.length} sessions`} />
            <Stat label="Planned vs actual" value={planned ? `${Math.round((actual / planned) * 100)}%` : "—"} sub={`${fmtMin(planned)} planned`} />
            <Stat label="Completed" value={weekSessions.length ? `${Math.round((completed / weekSessions.length) * 100)}%` : "—"} sub={`${distractions} distractions`} />
          </div>
          <div className="mt-5 space-y-1.5">
            {Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)).map((d) => {
              const m = focusMinutes(db, d, d);
              return (
                <div key={d} className="flex items-center gap-2 text-xs">
                  <span className="w-10 text-muted">{fmtDate(d, { weekday: "short" })}</span>
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-sunken">
                    <div className={d === today ? "h-full rounded-full bg-accent" : "h-full rounded-full bg-accent/50"} style={{ width: `${Math.min(100, (m / Math.max(db.settings.dailyFocusTargetMin, 1)) * 100)}%` }} />
                  </div>
                  <span className="w-12 text-right text-muted">{fmtMin(m)}</span>
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="lg:col-span-5" title="Session history">
          {history.length === 0 ? <Empty>No sessions yet. Your first one starts above.</Empty> : (
            <div className="divide-y divide-line">
              {history.map((s) => (
                <div key={s.id} className="group flex flex-wrap items-center gap-3 py-2.5 text-sm">
                  <span className="w-28 text-xs text-faint">{fmtDate(dateOf(s.start), { month: "short", day: "numeric" })} · {fmtTime(s.start)}</span>
                  <AreaDot area={s.area} />
                  <span className="min-w-0 flex-1 truncate text-ink">{s.label || "Untitled session"}{s.note && <span className="text-muted"> — {s.note}</span>}</span>
                  {s.distractions > 0 && <span className="text-xs text-warn">{s.distractions}× distracted</span>}
                  <span className="text-xs text-muted">{fmtMin(s.actualMin)} / {fmtMin(s.plannedMin)}</span>
                  {s.outcome && <Badge tone={s.outcome === "completed" ? "success" : s.outcome === "partial" ? "warn" : "danger"}>{s.outcome}</Badge>}
                  <button aria-label="Delete session" onClick={() => remove("sessions", s.id)} className="rounded p-1 text-faint opacity-0 hover:text-danger group-hover:opacity-100"><Trash2 size={14} /></button>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
