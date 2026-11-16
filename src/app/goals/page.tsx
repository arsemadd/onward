"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight, Pencil, Trash2 } from "lucide-react";
import { useDB } from "@/components/StoreProvider";
import { TaskQuickAdd, TaskRow } from "@/components/tasks";
import { AreaDot, Badge, Button, Card, Empty, Input, Label, PageHeader, Progress, Select, areaOptions, cx } from "@/components/ui";
import { DAY_NAMES, nowIso, uid } from "@/lib/dates";
import { expectedPct, goalProgress, isOpen } from "@/lib/engine";
import type { Area, Goal, GoalLevel, MetricSource } from "@/lib/types";

const LEVELS: { id: GoalLevel; label: string }[] = [
  { id: "vision", label: "Life vision" },
  { id: "annual", label: "Annual goal" },
  { id: "monthly", label: "Monthly outcome" },
];

const SOURCES: { value: MetricSource | ""; label: string }[] = [
  { value: "", label: "No metric (use sub-goals / tasks)" },
  { value: "tasks", label: "Completed linked tasks" },
  { value: "applications", label: "Job applications submitted" },
  { value: "focusMinutes", label: "Focus minutes" },
  { value: "courseOutputs", label: "Learning portfolio outputs" },
  { value: "manual", label: "Manual number" },
];

function GoalForm({ initial, onDone }: { initial?: Partial<Goal>; onDone: () => void }) {
  const { db, upsert } = useDB();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [level, setLevel] = useState<GoalLevel>(initial?.level ?? "monthly");
  const [parentId, setParentId] = useState(initial?.parentId ?? "");
  const [area, setArea] = useState<Area>(initial?.area ?? "career");
  const [source, setSource] = useState<MetricSource | "">(initial?.metric?.source ?? "");
  const [target, setTarget] = useState(String(initial?.metric?.target ?? ""));
  const [unit, setUnit] = useState(initial?.metric?.unit ?? "");
  const [why, setWhy] = useState(initial?.why ?? "");

  const parentLevel: GoalLevel | null = level === "monthly" ? "annual" : level === "annual" ? "vision" : null;
  const parents = db.goals.filter((g) => g.level === parentLevel && g.status !== "done");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    const goal: Goal = {
      id: initial?.id ?? uid(),
      createdAt: initial?.createdAt ?? nowIso(),
      status: initial?.status ?? "active",
      title: title.trim(),
      level,
      parentId: parentLevel ? parentId || parents[0]?.id : undefined,
      area,
      why: why || undefined,
      metric: source && Number(target) > 0 ? { source, target: Number(target), unit: unit || source, current: initial?.metric?.current } : undefined,
    };
    await upsert("goals", goal);
    onDone();
  }

  return (
    <form onSubmit={save} className="grid gap-3 sm:grid-cols-2">
      <Label text="Goal" className="sm:col-span-2"><Input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Land 3 interviews" /></Label>
      <Label text="Level"><Select value={level} onChange={(e) => setLevel(e.target.value as GoalLevel)} options={LEVELS.map((l) => ({ value: l.id, label: l.label }))} /></Label>
      <Label text="Area"><Select value={area} onChange={(e) => setArea(e.target.value as Area)} options={areaOptions} /></Label>
      {parentLevel && (
        <Label text={`Contributes to (${parentLevel})`} className="sm:col-span-2">
          <Select value={parentId || parents[0]?.id || ""} onChange={(e) => setParentId(e.target.value)} options={parents.map((p) => ({ value: p.id, label: p.title }))} />
        </Label>
      )}
      <Label text="Measure progress by"><Select value={source} onChange={(e) => setSource(e.target.value as MetricSource)} options={SOURCES} /></Label>
      {source && (
        <div className="grid grid-cols-2 gap-2">
          <Label text="Target"><Input type="number" min={1} value={target} onChange={(e) => setTarget(e.target.value)} /></Label>
          <Label text="Unit"><Input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="applications" /></Label>
        </div>
      )}
      <Label text="Why it matters (optional)" className="sm:col-span-2"><Input value={why} onChange={(e) => setWhy(e.target.value)} /></Label>
      <div className="flex justify-end gap-2 sm:col-span-2">
        <Button type="button" variant="ghost" onClick={onDone}>Cancel</Button>
        <Button type="submit" variant="primary">Save goal</Button>
      </div>
    </form>
  );
}

function GoalNode({ goal, depth }: { goal: Goal; depth: number }) {
  const { db, today, upsert, remove } = useDB();
  const [open, setOpen] = useState(depth < 2);
  const [editing, setEditing] = useState(false);
  const p = goalProgress(db, goal, today);
  const expected = goal.level === "vision" ? null : expectedPct(goal, today);
  const behind = expected !== null && p.pct + 10 < expected && goal.status === "active";
  const children = db.goals.filter((g) => g.parentId === goal.id);
  const habits = db.habits.filter((h) => h.goalId === goal.id && h.active);
  const tasks = db.tasks.filter((t) => t.goalId === goal.id && (isOpen(t) || t.date === today));

  if (editing) return <Card className="my-2"><GoalForm initial={goal} onDone={() => setEditing(false)} /></Card>;

  return (
    <div className={cx(depth > 0 && "ml-4 border-l border-line pl-4")}>
      <div className={cx("group my-2 rounded-xl border bg-surface p-4", goal.status === "paused" ? "opacity-60" : "", depth === 0 ? "border-accent bg-accent-soft/40" : "border-line")}>
        <div className="flex items-start gap-2">
          <button onClick={() => setOpen(!open)} className="mt-0.5 text-muted">{open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}</button>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">{LEVELS.find((l) => l.id === goal.level)?.label}</div>
            <div className="flex flex-wrap items-center gap-2 font-medium text-ink">
              <AreaDot area={goal.area} /> {goal.title}
              {goal.status === "done" && <Badge tone="success">Done</Badge>}
              {goal.status === "paused" && <Badge>Paused</Badge>}
              {behind && <Badge tone="warn">Behind pace</Badge>}
            </div>
            {goal.why && <div className="text-xs text-muted">{goal.why}</div>}
            <div className="mt-2 flex items-center gap-3">
              <Progress value={p.pct} tone={behind ? "warn" : goal.status === "done" ? "success" : "accent"} className="max-w-xs" />
              <span className="shrink-0 text-xs text-muted">{p.label}{expected !== null && goal.status === "active" ? ` · expected ~${expected}%` : ""}</span>
            </div>
            {goal.metric?.source === "manual" && (
              <div className="mt-2 flex items-center gap-2 text-xs text-muted">
                Current:
                <Input type="number" className="w-24" value={goal.metric.current ?? 0} onChange={(e) => upsert("goals", { ...goal, metric: { ...goal.metric!, current: Number(e.target.value) } })} />
              </div>
            )}
          </div>
          <div className="flex gap-1 opacity-0 group-hover:opacity-100">
            <Select
              className="w-24 py-1 text-xs"
              value={goal.status}
              onChange={(e) => upsert("goals", { ...goal, status: e.target.value as Goal["status"] })}
              options={[{ value: "active", label: "Active" }, { value: "paused", label: "Paused" }, { value: "done", label: "Done" }]}
            />
            <button onClick={() => setEditing(true)} className="rounded p-1 text-muted hover:bg-sunken"><Pencil size={14} /></button>
            <button onClick={() => confirm(`Delete "${goal.title}"? Sub-goals stay but become unlinked.`) && remove("goals", goal.id)} className="rounded p-1 text-muted hover:bg-sunken hover:text-danger"><Trash2 size={14} /></button>
          </div>
        </div>

        {open && goal.level === "monthly" && (
          <div className="mt-3 space-y-2 border-t border-line pt-3">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">Daily actions</div>
            {habits.map((h) => (
              <div key={h.id} className="flex items-center gap-2 px-2 text-sm text-ink-2">
                <AreaDot area={h.area} /> {h.title}
                <span className="text-xs text-muted">{h.days.length === 7 ? "daily" : h.days.map((d) => DAY_NAMES[d]).join(" ")}</span>
              </div>
            ))}
            {tasks.map((t) => <TaskRow key={t.id} task={t} showDate />)}
            {!habits.length && !tasks.length && <p className="px-2 text-xs text-muted">No actions yet. A goal without daily actions is a wish.</p>}
            <TaskQuickAdd goalId={goal.id} compact />
          </div>
        )}
      </div>
      {open && children.map((c) => <GoalNode key={c.id} goal={c} depth={depth + 1} />)}
    </div>
  );
}

export default function GoalsPage() {
  const { db } = useDB();
  const [adding, setAdding] = useState(false);
  const ids = new Set(db.goals.map((g) => g.id));
  const roots = db.goals.filter((g) => !g.parentId || !ids.has(g.parentId));

  return (
    <>
      <PageHeader
        title="Goals"
        subtitle="Life vision → annual goals → monthly outcomes → daily actions. Every task should move something here."
        actions={<Button variant="primary" onClick={() => setAdding(true)}>New goal</Button>}
      />
      {adding && <Card className="mb-4" title="New goal"><GoalForm onDone={() => setAdding(false)} /></Card>}
      {roots.length === 0 ? <Empty>Start with your life vision.</Empty> : roots.map((g) => <GoalNode key={g.id} goal={g} depth={0} />)}
    </>
  );
}
