"use client";

import { useState } from "react";
import { ArrowRight, Bell, BellOff, ExternalLink, Link2, Pencil, Play, Trash2 } from "lucide-react";
import { useFocus } from "./FocusProvider";
import { useDB } from "./StoreProvider";
import { AreaDot, Badge, Button, Input, Label, Select, cx } from "./ui";
import { guessArea, guessKind } from "@/lib/classify";
import { addDays, fmtDate, nowIso, uid } from "@/lib/dates";
import { REMINDER_PRESETS, askNotificationPermission, defaultPreset, describeReminder, moveTask, normalizeUrl, reminderIso, splitUrl, taskLink, toLocalInput, type ReminderPreset } from "@/lib/reminders";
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

export function ReminderPicker({ date, preset, onPreset, custom, onCustom }: { date?: string; preset: ReminderPreset; onPreset: (p: ReminderPreset) => void; custom: string; onCustom: (v: string) => void }) {
  const options = date ? REMINDER_PRESETS : REMINDER_PRESETS.filter((p) => p.value === "none" || p.value === "custom");
  return (
    <div className="flex flex-wrap gap-2">
      <Select className="min-w-40 flex-1" value={preset} onChange={(e) => onPreset(e.target.value as ReminderPreset)} options={options} />
      {preset === "custom" && <Input className="w-52 flex-1" type="datetime-local" value={custom} onChange={(e) => onCustom(e.target.value)} />}
    </div>
  );
}

export function TaskQuickAdd({ date, goalId: fixedGoal, compact }: { date?: string; goalId?: string; compact?: boolean }) {
  const { db, today, upsert } = useDB();
  const goalOptions = useGoalOptions();
  const [title, setTitle] = useState("");
  const [goalId, setGoalId] = useState(fixedGoal ?? "");
  const [when, setWhen] = useState(date ?? today);
  const [estimate, setEstimate] = useState("");
  const [priority, setPriority] = useState("2");
  const [link, setLink] = useState("");
  const [chosenPreset, setChosenPreset] = useState<ReminderPreset | null>(null);
  const [custom, setCustom] = useState("");

  const preset = chosenPreset ?? defaultPreset(when, today);
  const customValue = custom || `${when || today}T09:00`;
  const remindAt = compact ? undefined : reminderIso(when || undefined, preset, customValue);
  const linkInvalid = link.trim() !== "" && !normalizeUrl(link);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || linkInvalid) return;
    const split = splitUrl(title);
    const goal = db.goals.find((g) => g.id === goalId);
    const task: Task = {
      id: uid(),
      title: split.title,
      goalId: goalId || undefined,
      area: guessArea(title, goal?.area ?? "personal"),
      kind: guessKind(title),
      date: when || undefined,
      estimateMin: estimate ? Number(estimate) : undefined,
      priority: Number(priority) as Task["priority"],
      status: "todo",
      deferrals: 0,
      createdAt: nowIso(),
      url: normalizeUrl(link) ?? split.url,
      remindAt,
    };
    if (goal && task.area === "personal") task.area = goal.area;
    if (remindAt) askNotificationPermission();
    await upsert("tasks", task);
    setTitle("");
    setEstimate("");
    setLink("");
  }

  if (compact) {
    return (
      <form onSubmit={add} className="flex gap-2">
        <Input className="min-w-0 flex-1" placeholder="Add a task — e.g. Apply to Acme product role" value={title} onChange={(e) => setTitle(e.target.value)} />
        <Button variant="primary" type="submit">Add</Button>
      </form>
    );
  }

  return (
    <form onSubmit={add} className="space-y-3 rounded-2xl border border-line bg-surface-2/60 p-3">
      <div className="flex gap-2">
        <Input className="min-w-0 flex-1" placeholder="Add a task — e.g. Apply to Acme product role" value={title} onChange={(e) => setTitle(e.target.value)} />
        <Button variant="primary" type="submit" disabled={!title.trim() || linkInvalid}>Add</Button>
      </div>
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_5.5rem_8.5rem]">
        <Label text="Goal"><Select value={goalId} onChange={(e) => setGoalId(e.target.value)} options={goalOptions} /></Label>
        <Label text="Day"><Input type="date" value={when} onChange={(e) => setWhen(e.target.value)} /></Label>
        <Label text="Minutes"><Input type="number" min={5} step={5} placeholder="30" value={estimate} onChange={(e) => setEstimate(e.target.value)} /></Label>
        <Label text="Priority"><Select value={priority} onChange={(e) => setPriority(e.target.value)} options={[{ value: "1", label: "High" }, { value: "2", label: "Medium" }, { value: "3", label: "Low" }]} /></Label>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <Label text="Link (optional)">
          <div className="relative">
            <Link2 size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
            <Input className={cx("pl-8", linkInvalid && "border-danger")} placeholder="https://… course, doc or job post" value={link} onChange={(e) => setLink(e.target.value)} />
          </div>
        </Label>
        <Label text="Reminder">
          <ReminderPicker date={when || undefined} preset={preset} onPreset={setChosenPreset} custom={customValue} onCustom={setCustom} />
        </Label>
      </div>
      <div className="flex items-center gap-1.5 text-xs text-muted">
        {remindAt ? <><Bell size={12} className="text-accent" /> Daymark will remind you {describeReminder(remindAt, today)}</> : <><BellOff size={12} /> No reminder</>}
      </div>
    </form>
  );
}

function TaskDetails({ task, onDone }: { task: Task; onDone: () => void }) {
  const { today, upsert } = useDB();
  const [link, setLink] = useState(taskLink(task) ?? "");
  const [date, setDate] = useState(task.date ?? "");
  const [preset, setPreset] = useState<ReminderPreset>(task.remindAt ? "custom" : "none");
  const [custom, setCustom] = useState(task.remindAt ? toLocalInput(task.remindAt) : `${task.date ?? today}T09:00`);
  const linkInvalid = link.trim() !== "" && !normalizeUrl(link);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (linkInvalid) return;
    const remindAt = reminderIso(date || undefined, preset, custom);
    if (remindAt) askNotificationPermission();
    await upsert("tasks", {
      ...task,
      title: task.url ? task.title : splitUrl(task.title).title,
      url: normalizeUrl(link),
      date: date || undefined,
      remindAt,
      remindedAt: remindAt === task.remindAt ? task.remindedAt : undefined,
    });
    onDone();
  }

  return (
    <form onSubmit={save} className="mx-2 mb-2 grid gap-2 rounded-xl border border-line bg-surface-2 p-3 sm:grid-cols-[minmax(0,1.3fr)_9.5rem_minmax(0,1.4fr)]">
      <Label text="Link"><Input autoFocus className={cx(linkInvalid && "border-danger")} placeholder="https://…" value={link} onChange={(e) => setLink(e.target.value)} /></Label>
      <Label text="Day"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Label>
      <Label text="Reminder"><ReminderPicker date={date || undefined} preset={preset} onPreset={setPreset} custom={custom} onCustom={setCustom} /></Label>
      <div className="flex justify-end gap-2 sm:col-span-3">
        <Button type="button" variant="ghost" size="sm" onClick={onDone}>Cancel</Button>
        <Button type="submit" variant="primary" size="sm" disabled={linkInvalid}>Save</Button>
      </div>
    </form>
  );
}

function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function TaskRow({ task, showDate }: { task: Task; showDate?: boolean }) {
  const { db, today, upsert, remove } = useDB();
  const { start, timer } = useFocus();
  const [editing, setEditing] = useState(false);
  const goal = db.goals.find((g) => g.id === task.goalId);
  const done = task.status === "done";
  const link = taskLink(task);
  const title = task.url ? task.title : splitUrl(task.title).title;

  const toggle = () =>
    upsert("tasks", { ...task, status: done ? "todo" : "done", completedAt: done ? undefined : nowIso() });

  const defer = () => {
    const base = task.date && task.date > today ? task.date : today;
    upsert("tasks", moveTask(task, addDays(base, 1), Date.now()));
  };

  const focus = () => start({ mode: "focus", plannedMin: task.estimateMin ?? 50, label: title, area: task.area, taskId: task.id, goalId: task.goalId });

  const overdue = !done && task.date && task.date < today;

  return (
    <div>
      <div className="group flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-surface-2">
        <input type="checkbox" checked={done} onChange={toggle} className="h-4 w-4 accent-[var(--accent)]" />
        <AreaDot area={task.area} />
        <div className="min-w-0 flex-1">
          <div className={cx("truncate text-sm", done ? "text-muted line-through" : "text-ink")}>{title}</div>
          <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
            {goal && <span className="truncate">→ {goal.title}</span>}
            {showDate && task.date && <span className={overdue ? "text-danger" : ""}>{fmtDate(task.date)}</span>}
            {task.dueDate && <span className="text-warn">due {fmtDate(task.dueDate)}</span>}
            {task.estimateMin && <span>{task.estimateMin}m</span>}
            {link && (
              <a href={link} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 text-accent hover:underline">
                <ExternalLink size={11} /> {hostOf(link)}
              </a>
            )}
            {task.remindAt && !done && (
              <span className={cx("inline-flex items-center gap-1", task.remindedAt ? "text-faint" : "text-ink-2")}>
                <Bell size={11} /> {describeReminder(task.remindAt, today)}
              </span>
            )}
            {task.deferrals >= 2 && <span className="text-warn">moved {task.deferrals}×</span>}
          </div>
        </div>
        {task.status === "partial" && <Badge tone="warn">Partial</Badge>}
        {task.status === "blocked" && <Badge tone="danger">Blocked</Badge>}
        {task.priority === 1 && !done && <Badge tone="accent">High</Badge>}
        <Badge>{KIND_LABEL[task.kind]}</Badge>
        <div className="flex opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
          {!done && !timer && (
            <button title="Start focus session" onClick={focus} className="rounded p-1 text-muted hover:bg-sunken hover:text-accent"><Play size={14} /></button>
          )}
          <button title="Link & reminder" onClick={() => setEditing(!editing)} className="rounded p-1 text-muted hover:bg-sunken hover:text-ink-2"><Pencil size={14} /></button>
          {!done && (
            <button title="Move to tomorrow" onClick={defer} className="rounded p-1 text-muted hover:bg-sunken hover:text-ink-2"><ArrowRight size={14} /></button>
          )}
          <button title="Delete" onClick={() => remove("tasks", task.id)} className="rounded p-1 text-muted hover:bg-sunken hover:text-danger"><Trash2 size={14} /></button>
        </div>
      </div>
      {editing && <TaskDetails task={task} onDone={() => setEditing(false)} />}
    </div>
  );
}
