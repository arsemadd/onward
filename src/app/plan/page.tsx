"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, Trash2 } from "lucide-react";
import { HabitWeek } from "@/components/habits";
import { useDB } from "@/components/StoreProvider";
import { TaskQuickAdd, TaskRow, useGoalOptions } from "@/components/tasks";
import { AreaDot, Button, Card, Empty, Input, Label, PageHeader, Select, areaOptions, cx } from "@/components/ui";
import { addDays, DAY_NAMES, fmtDate, fmtMin, startOfWeek, uid } from "@/lib/dates";
import { habitsDueOn, isOpen } from "@/lib/engine";
import { defaultPreset, moveTask, reminderIso } from "@/lib/reminders";
import type { Area, Habit } from "@/lib/types";

function HabitForm({ onDone }: { onDone: () => void }) {
  const { today, upsert } = useDB();
  const goalOptions = useGoalOptions();
  const [title, setTitle] = useState("");
  const [area, setArea] = useState<Area>("health");
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [targetMin, setTargetMin] = useState("");
  const [timeOfDay, setTimeOfDay] = useState<Habit["timeOfDay"] | "">("");
  const [goalId, setGoalId] = useState("");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !days.length) return;
    await upsert("habits", { id: uid(), title: title.trim(), area, days, targetMin: targetMin ? Number(targetMin) : undefined, timeOfDay: timeOfDay || undefined, goalId: goalId || undefined, active: true, startDate: today });
    onDone();
  }

  return (
    <form onSubmit={save} className="grid gap-3 sm:grid-cols-3">
      <Label text="Routine" className="sm:col-span-2"><Input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Evening walk" /></Label>
      <Label text="Area"><Select value={area} onChange={(e) => setArea(e.target.value as Area)} options={areaOptions} /></Label>
      <div className="sm:col-span-3">
        <div className="mb-1 text-xs font-medium text-muted">Days</div>
        <div className="flex gap-1">
          {DAY_NAMES.map((d, i) => (
            <button type="button" key={d} onClick={() => setDays((xs) => (xs.includes(i) ? xs.filter((x) => x !== i) : [...xs, i].sort()))} className={cx("rounded-md px-2 py-1 text-xs", days.includes(i) ? "bg-accent text-white" : "bg-sunken text-muted")}>
              {d}
            </button>
          ))}
        </div>
      </div>
      <Label text="Minutes (optional)"><Input type="number" value={targetMin} onChange={(e) => setTargetMin(e.target.value)} /></Label>
      <Label text="Time of day"><Select value={timeOfDay ?? ""} onChange={(e) => setTimeOfDay(e.target.value as Habit["timeOfDay"])} options={[{ value: "", label: "Any time" }, { value: "morning", label: "Morning" }, { value: "afternoon", label: "Afternoon" }, { value: "evening", label: "Evening" }]} /></Label>
      <Label text="Goal"><Select value={goalId} onChange={(e) => setGoalId(e.target.value)} options={goalOptions} /></Label>
      <div className="flex justify-end gap-2 sm:col-span-3">
        <Button type="button" variant="ghost" onClick={onDone}>Cancel</Button>
        <Button type="submit" variant="primary">Add routine</Button>
      </div>
    </form>
  );
}

export default function PlanPage() {
  const { db, today, upsert, remove } = useDB();
  const [day, setDay] = useState(today);
  const [addingHabit, setAddingHabit] = useState(false);

  const week = Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(day), i));
  const dayTasks = db.tasks.filter((t) => t.date === day);
  const overdue = db.tasks.filter((t) => isOpen(t) && t.date && t.date < today);
  const backlog = db.tasks.filter((t) => isOpen(t) && !t.date);
  const load = (d: string) =>
    db.tasks.filter((t) => t.date === d && t.status !== "done").reduce((s, t) => s + (t.estimateMin ?? 30), 0) +
    habitsDueOn(db, d).reduce((s, h) => s + (h.targetMin ?? 15), 0);

  return (
    <>
      <PageHeader title="Plan" subtitle="Plan the day and the week. Load bars include tasks and routines so you can see overcommitment before it happens." />

      <div className="mb-5 grid grid-cols-7 gap-2">
        {week.map((d) => {
          const minutes = load(d);
          return (
            <button key={d} onClick={() => setDay(d)} className={cx("rounded-xl border p-2 text-left", d === day ? "border-accent bg-accent-soft" : "border-line bg-surface hover:bg-surface-2")}>
              <div className={cx("text-xs", d === today ? "font-semibold text-accent" : "text-muted")}>{fmtDate(d, { weekday: "short", day: "numeric" })}</div>
              <div className="text-sm font-medium">{db.tasks.filter((t) => t.date === d).length} tasks</div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-sunken">
                <div className={cx("h-full", minutes > 540 ? "bg-danger" : minutes > 360 ? "bg-warn" : "bg-success")} style={{ width: `${Math.min(100, (minutes / 600) * 100)}%` }} />
              </div>
              <div className="text-[10px] text-muted">{fmtMin(minutes)}</div>
            </button>
          );
        })}
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card
          className="lg:col-span-2"
          title={fmtDate(day, { weekday: "long", month: "short", day: "numeric" })}
          action={
            <div className="flex gap-1">
              <Button variant="ghost" onClick={() => setDay(addDays(day, -1))}><ChevronLeft size={14} /></Button>
              <Button variant="ghost" onClick={() => setDay(today)}>Today</Button>
              <Button variant="ghost" onClick={() => setDay(addDays(day, 1))}><ChevronRight size={14} /></Button>
            </div>
          }
        >
          <TaskQuickAdd key={day} date={day} />
          <div className="mt-3">
            {dayTasks.length === 0 ? <Empty>No tasks planned.</Empty> : dayTasks.sort((a, b) => a.priority - b.priority).map((t) => <TaskRow key={t.id} task={t} />)}
          </div>
          <div className="mt-4 border-t border-line pt-3">
            <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">Routines</div>
            {habitsDueOn(db, day).map((h) => (
              <div key={h.id} className="flex items-center gap-2 px-2 py-1 text-sm text-ink-2"><AreaDot area={h.area} /> {h.title} {h.targetMin && <span className="text-xs text-muted">{h.targetMin}m</span>}</div>
            ))}
          </div>
        </Card>

        <div className="space-y-5">
          <Card title={`Overdue (${overdue.length})`}>
            {overdue.length === 0 ? <Empty>Nothing overdue.</Empty> : (
              <>
                {overdue.map((t) => <TaskRow key={t.id} task={t} showDate />)}
                <Button className="mt-2 w-full" onClick={() => upsert("tasks", overdue.map((t) => moveTask(t, today, Date.now())))}>Move all to today</Button>
              </>
            )}
          </Card>
          <Card title={`Backlog (${backlog.length})`}>
            {backlog.length === 0 ? <Empty>Captured items without a date appear here.</Empty> : backlog.map((t) => (
              <div key={t.id} className="flex items-center gap-1">
                <div className="min-w-0 flex-1"><TaskRow task={t} /></div>
                <Button variant="ghost" className="text-xs" onClick={() => upsert("tasks", { ...t, date: day, remindAt: t.remindAt ?? reminderIso(day, defaultPreset(day, today)) })}>Plan</Button>
              </div>
            ))}
          </Card>
        </div>

        <Card className="lg:col-span-3" title="Routines & habits" action={<Button onClick={() => setAddingHabit(true)}>Add routine</Button>}>
          {addingHabit && <div className="mb-4 rounded-xl border border-line p-4"><HabitForm onDone={() => setAddingHabit(false)} /></div>}
          <div className="divide-y divide-line">
            {db.habits.map((h) => (
              <div key={h.id} className={cx("group flex flex-wrap items-center gap-3 py-2", !h.active && "opacity-50")}>
                <AreaDot area={h.area} />
                <div className="min-w-40 flex-1">
                  <div className="text-sm font-medium text-ink">{h.title}</div>
                  <div className="text-xs text-muted">
                    {h.days.length === 7 ? "Every day" : h.days.map((d) => DAY_NAMES[d]).join(", ")}
                    {h.targetMin ? ` · ${h.targetMin}m` : ""}
                    {h.timeOfDay ? ` · ${h.timeOfDay}` : ""}
                    {h.goalId ? ` · → ${db.goals.find((g) => g.id === h.goalId)?.title ?? ""}` : ""}
                  </div>
                </div>
                <HabitWeek habit={h} end={today} />
                <Button variant="ghost" className="text-xs" onClick={() => upsert("habits", { ...h, active: !h.active })}>{h.active ? "Pause" : "Resume"}</Button>
                <button onClick={() => confirm(`Delete routine "${h.title}"?`) && remove("habits", h.id)} className="rounded p-1 text-faint hover:text-danger"><Trash2 size={14} /></button>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}
