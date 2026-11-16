"use client";

import { useState } from "react";
import { ArrowRight, Play, Trash2 } from "lucide-react";
import { useFocus } from "./FocusProvider";
import { useDB } from "./StoreProvider";
import { AreaDot, Badge, Button, Input, Select, cx } from "./ui";
import { guessArea, guessKind } from "@/lib/classify";
import { addDays, fmtDate, nowIso, uid } from "@/lib/dates";
import type { Task, TaskKind } from "@/lib/types";

const KIND_LABEL: Record<TaskKind, string> = { output: "Output", consume: "Consume", admin: "Admin" };

export function useGoalOptions(includeNone = true) {
  const { db } = useDB();
  const opts = db.goals
    .filter((g) => g.status === "active" && g.level !== "vision")
    .sort((a, b) => (a.level === b.level ? 0 : a.level === "monthly" ? -1 : 1))
    .map((g) => ({ value: g.id, label: `${g.level === "monthly" ? "◦" : "●"} ${g.title}` }));
  return includeNone ? [{ value: "", label: "No goal" }, ...opts] : opts;
}

export function TaskQuickAdd({ date, goalId: fixedGoal, compact }: { date?: string; goalId?: string; compact?: boolean }) {
  const { db, today, upsert } = useDB();
  const goalOptions = useGoalOptions();
  const [title, setTitle] = useState("");
  const [goalId, setGoalId] = useState(fixedGoal ?? "");
  const [when, setWhen] = useState(date ?? today);
  const [estimate, setEstimate] = useState("");
  const [priority, setPriority] = useState("2");

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    const goal = db.goals.find((g) => g.id === goalId);
    const task: Task = {
      id: uid(),
      title: title.trim(),
      goalId: goalId || undefined,
      area: guessArea(title, goal?.area ?? "personal"),
      kind: guessKind(title),
      date: when || undefined,
      estimateMin: estimate ? Number(estimate) : undefined,
      priority: Number(priority) as Task["priority"],
      status: "todo",
      deferrals: 0,
      createdAt: nowIso(),
    };
    if (goal && task.area === "personal") task.area = goal.area;
    await upsert("tasks", task);
    setTitle("");
    setEstimate("");
  }

  return (
    <form onSubmit={add} className="flex flex-wrap gap-2">
      <Input className="min-w-56 flex-1 basis-64" placeholder="Add a task — e.g. Apply to Acme product role" value={title} onChange={(e) => setTitle(e.target.value)} />
      {!compact && (
        <>
          <Select className="w-auto max-w-56 flex-1" value={goalId} onChange={(e) => setGoalId(e.target.value)} options={goalOptions} />
          <Input className="w-36" type="date" value={when} onChange={(e) => setWhen(e.target.value)} />
          <Input className="w-20" type="number" min={5} step={5} placeholder="min" value={estimate} onChange={(e) => setEstimate(e.target.value)} />
          <Select className="w-24" value={priority} onChange={(e) => setPriority(e.target.value)} options={[{ value: "1", label: "High" }, { value: "2", label: "Medium" }, { value: "3", label: "Low" }]} />
        </>
      )}
      <Button variant="primary" type="submit">Add</Button>
    </form>
  );
}

export function TaskRow({ task, showDate }: { task: Task; showDate?: boolean }) {
  const { db, today, upsert, remove } = useDB();
  const { start, timer } = useFocus();
  const goal = db.goals.find((g) => g.id === task.goalId);
  const done = task.status === "done";

  const toggle = () =>
    upsert("tasks", { ...task, status: done ? "todo" : "done", completedAt: done ? undefined : nowIso() });

  const defer = () => {
    const base = task.date && task.date > today ? task.date : today;
    upsert("tasks", { ...task, date: addDays(base, 1), deferrals: task.deferrals + 1 });
  };

  const focus = () => start({ mode: "focus", plannedMin: task.estimateMin ?? 50, label: task.title, area: task.area, taskId: task.id, goalId: task.goalId });

  const overdue = !done && task.date && task.date < today;

  return (
    <div className="group flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-surface-2">
      <input type="checkbox" checked={done} onChange={toggle} className="h-4 w-4 accent-[var(--accent)]" />
      <AreaDot area={task.area} />
      <div className="min-w-0 flex-1">
        <div className={cx("truncate text-sm", done ? "text-muted line-through" : "text-ink")}>{task.title}</div>
        <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
          {goal && <span className="truncate">→ {goal.title}</span>}
          {showDate && task.date && <span className={overdue ? "text-danger" : ""}>{fmtDate(task.date)}</span>}
          {task.dueDate && <span className="text-warn">due {fmtDate(task.dueDate)}</span>}
          {task.estimateMin && <span>{task.estimateMin}m</span>}
          {task.deferrals >= 2 && <span className="text-warn">moved {task.deferrals}×</span>}
        </div>
      </div>
      {task.status === "partial" && <Badge tone="warn">Partial</Badge>}
      {task.status === "blocked" && <Badge tone="danger">Blocked</Badge>}
      {task.priority === 1 && !done && <Badge tone="accent">High</Badge>}
      <Badge>{KIND_LABEL[task.kind]}</Badge>
      <div className="flex opacity-0 transition-opacity group-hover:opacity-100">
        {!done && !timer && (
          <button title="Start focus session" onClick={focus} className="rounded p-1 text-muted hover:bg-sunken hover:text-accent"><Play size={14} /></button>
        )}
        {!done && (
          <button title="Move to tomorrow" onClick={defer} className="rounded p-1 text-muted hover:bg-sunken hover:text-ink-2"><ArrowRight size={14} /></button>
        )}
        <button title="Delete" onClick={() => remove("tasks", task.id)} className="rounded p-1 text-muted hover:bg-sunken hover:text-danger"><Trash2 size={14} /></button>
      </div>
    </div>
  );
}
