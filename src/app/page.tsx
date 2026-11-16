"use client";

import Link from "next/link";
import { useState } from "react";
import { AlertTriangle, CalendarClock, ChevronLeft, ChevronRight, Lightbulb, Maximize2, Minus, Play, Plus, Sparkles, ThumbsUp } from "lucide-react";
import { useFocus } from "@/components/FocusProvider";
import { useHabitToggle } from "@/components/habits";
import { Landscape } from "@/components/Landscape";
import { useDB } from "@/components/StoreProvider";
import { TaskRow, useGoalOptions } from "@/components/tasks";
import { AreaDot, Badge, Button, Card, Chip, Empty, Input, Progress, Select, cx } from "@/components/ui";
import { guessArea, guessKind } from "@/lib/classify";
import { DAY_NAMES, addDays, dateOf, fmtMin, fmtTime, nowIso, parseDate, startOfWeek, toDateStr, uid } from "@/lib/dates";
import { agenda, expectedPct, focusMinutes, goalProgress, isOpen, notifications, patterns, topPriorities } from "@/lib/engine";
import type { Task } from "@/lib/types";

const nowDate = () => new Date();

function greeting() {
  const h = nowDate().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

/* ---------- hero ---------- */

function Hero() {
  const { db, today } = useDB();
  const openToday = db.tasks.filter((t) => isOpen(t) && t.date && t.date <= today).length;
  const now = nowDate().toISOString();
  const nextEvent = db.events.filter((e) => !e.allDay && dateOf(e.start) === today && e.start > now).sort((a, b) => a.start.localeCompare(b.start))[0];
  const top = topPriorities(db, today)[0];
  const name = db.settings.name?.split(" ")[0];

  return (
    <div className="relative min-h-60 overflow-hidden rounded-3xl bg-surface shadow-card lg:col-span-2">
      <Landscape className="absolute inset-0 h-full w-full" />
      <div className="relative flex h-full flex-col justify-between gap-8 p-6 sm:p-8">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">{greeting()}{name ? `, ${name}` : ""}</h1>
          <p className="mt-2 text-sm text-ink-2">
            {openToday === 0 ? "Nothing scheduled yet — pick one thing that matters." : <>You have <span className="font-semibold text-ink">{openToday} task{openToday === 1 ? "" : "s"}</span> for today</>}
          </p>
        </div>
        {(nextEvent || top) && (
          <div className="max-w-xs rounded-2xl bg-surface/90 p-4 shadow-card backdrop-blur">
            <div className="flex items-center gap-1.5 text-xs font-medium text-muted"><CalendarClock size={13} /> Up next</div>
            {nextEvent ? (
              <>
                <div className="mt-1 truncate font-semibold text-ink">{nextEvent.title}</div>
                <div className="text-xs text-muted">{fmtTime(nextEvent.start)}{nextEvent.end ? ` – ${fmtTime(nextEvent.end)}` : ""}</div>
              </>
            ) : (
              <>
                <div className="mt-1 truncate font-semibold text-ink">{top!.title}</div>
                <div className="truncate text-xs text-muted">{top!.reason}</div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- calendar ---------- */

function MiniCalendar() {
  const { db, today } = useDB();
  const [offset, setOffset] = useState(0);
  const base = parseDate(today);
  const month = new Date(base.getFullYear(), base.getMonth() + offset, 1);
  const first = toDateStr(month);
  const gridStart = startOfWeek(first);
  const days = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const busy = new Set<string>([...db.tasks.filter((t) => t.date && isOpen(t)).map((t) => t.date!), ...db.events.map((e) => dateOf(e.start))]);
  const weeks = days.slice(35).some((d) => parseDate(d).getMonth() === month.getMonth()) ? 6 : 5;

  return (
    <Card padded={false} className="p-5">
      <div className="mb-3 flex items-center justify-between">
        <div className="font-semibold text-ink">{month.toLocaleDateString([], { month: "long", year: "numeric" })}</div>
        <div className="flex gap-1">
          <button aria-label="Previous month" onClick={() => setOffset(offset - 1)} className="rounded-lg p-1 text-muted hover:bg-sunken"><ChevronLeft size={16} /></button>
          <button aria-label="Next month" onClick={() => setOffset(offset + 1)} className="rounded-lg p-1 text-muted hover:bg-sunken"><ChevronRight size={16} /></button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-y-1 text-center text-xs">
        {[1, 2, 3, 4, 5, 6, 0].map((d) => <div key={d} className="pb-1 text-faint">{DAY_NAMES[d].slice(0, 2)}</div>)}
        {days.slice(0, weeks * 7).map((d) => {
          const inMonth = parseDate(d).getMonth() === month.getMonth();
          return (
            <div key={d} className="flex flex-col items-center">
              <span className={cx("flex h-8 w-8 items-center justify-center rounded-full", d === today ? "bg-accent font-semibold text-accent-fg" : inMonth ? "text-ink-2" : "text-faint/60")}>{parseDate(d).getDate()}</span>
              <span className={cx("h-1 w-1 rounded-full", busy.has(d) && d !== today ? "bg-warm" : "bg-transparent")} />
            </div>
          );
        })}
      </div>
    </Card>
  );
}

/* ---------- add task bar ---------- */

type When = "today" | "tomorrow" | "week" | "custom";

function AddTaskBar() {
  const { db, today, upsert } = useDB();
  const goalOptions = useGoalOptions();
  const [title, setTitle] = useState("");
  const [when, setWhen] = useState<When>("today");
  const [custom, setCustom] = useState(addDays(today, 2));
  const [goalId, setGoalId] = useState("");

  const dateFor = (w: When) => (w === "today" ? today : w === "tomorrow" ? addDays(today, 1) : w === "week" ? undefined : custom);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    const goal = db.goals.find((g) => g.id === goalId);
    const area = guessArea(title, goal?.area ?? "personal");
    const task: Task = {
      id: uid(),
      title: title.trim(),
      goalId: goalId || undefined,
      area: goal && area === "personal" ? goal.area : area,
      kind: guessKind(title),
      date: dateFor(when),
      dueDate: when === "week" ? addDays(startOfWeek(today), 6) : undefined,
      priority: 2,
      status: "todo",
      deferrals: 0,
      createdAt: nowIso(),
    };
    await upsert("tasks", task);
    setTitle("");
  }

  return (
    <form onSubmit={add} className="rounded-3xl bg-surface p-4 shadow-card">
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent"><Plus size={18} /></span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add task for today" className="min-w-0 flex-1 bg-transparent text-[15px] text-ink placeholder:text-faint focus:outline-none" />
        <Button variant="primary" type="submit" disabled={!title.trim()}>Add</Button>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-1.5 pl-12">
        {([["today", "Today"], ["tomorrow", "Tomorrow"], ["week", "This week"], ["custom", "Custom"]] as [When, string][]).map(([w, label]) => (
          <Chip key={w} type="button" active={when === w} onClick={() => setWhen(w)}>{label}</Chip>
        ))}
        {when === "custom" && <Input type="date" className="h-8 w-36 py-0" value={custom} onChange={(e) => setCustom(e.target.value)} />}
        <Select className="h-8 w-auto max-w-52 py-0 text-xs" value={goalId} onChange={(e) => setGoalId(e.target.value)} options={goalOptions} />
      </div>
    </form>
  );
}

/* ---------- focus card ---------- */

function FocusCard() {
  const { db, today } = useDB();
  const { start, timer, setImmersive } = useFocus();
  const [minutes, setMinutes] = useState(30);
  const focusToday = focusMinutes(db, today, today);
  const top = topPriorities(db, today).find((p) => p.taskId);
  const task = db.tasks.find((t) => t.id === top?.taskId);

  return (
    <Card tone="mint" padded={false} className="p-5">
      <div className="flex items-center justify-between">
        <div className="font-semibold text-ink">Focus timer</div>
        <span className="text-xs text-ink-2">{fmtMin(focusToday)} / {fmtMin(db.settings.dailyFocusTargetMin)} today</span>
      </div>
      {timer ? (
        <Button variant="primary" className="mt-5 w-full" onClick={() => setImmersive(true)}><Maximize2 size={15} /> Return to focus</Button>
      ) : (
        <>
          <div className="mt-4 flex items-center justify-between">
            <button aria-label="Less time" onClick={() => setMinutes(Math.max(5, minutes - 5))} className="flex h-10 w-10 items-center justify-center rounded-full bg-surface/70 text-ink hover:bg-surface"><Minus size={16} /></button>
            <div className="text-center"><span className="text-3xl font-semibold tabular-nums text-ink">{minutes}</span> <span className="text-sm text-ink-2">mins</span></div>
            <button aria-label="More time" onClick={() => setMinutes(Math.min(180, minutes + 5))} className="flex h-10 w-10 items-center justify-center rounded-full bg-surface/70 text-ink hover:bg-surface"><Plus size={16} /></button>
          </div>
          <div className="mt-3 truncate text-center text-xs text-ink-2">{task ? `On: ${task.title}` : "Set your intent once you start"}</div>
          <Button variant="primary" className="mt-4 w-full" onClick={() => start({ mode: "focus", plannedMin: minutes, label: task?.title ?? "", area: task?.area ?? "personal", taskId: task?.id, goalId: task?.goalId })}>
            <Play size={15} /> Start focus
          </Button>
        </>
      )}
    </Card>
  );
}

/* ---------- page ---------- */

export default function TodayPage() {
  const { db, today, upsert } = useDB();
  const toggleHabit = useHabitToggle();
  const priorities = topPriorities(db, today);
  const items = agenda(db, today);
  const notes = notifications(db, today).filter((n) => n.level !== "info").slice(0, 4);
  const insights = patterns(db, today).slice(0, 2);
  const habits = items.filter((i) => i.kind === "habit");
  const events = items.filter((i) => i.kind === "event");
  const prioritized = new Set(priorities.map((p) => p.taskId).filter(Boolean));
  const otherTasks = db.tasks
    .filter((t) => (t.date === today || (t.date && t.date < today && isOpen(t))) && !prioritized.has(t.id))
    .sort((a, b) => Number(a.status === "done") - Number(b.status === "done") || a.priority - b.priority);
  const monthly = db.goals.filter((g) => g.status === "active" && g.level === "monthly").slice(0, 4);

  async function planSuggested(title: string, area: Task["area"]) {
    await upsert("tasks", { id: uid(), title, area, kind: "output", date: today, priority: 1, status: "todo", deferrals: 0, createdAt: nowIso() });
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-3">
        <Hero />
        <MiniCalendar />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <AddTaskBar />

          <Card title="What matters today" icon={<Sparkles size={16} className="text-accent" />}>
            {priorities.length === 0 && otherTasks.length === 0 ? (
              <Empty>Nothing planned. Add one task above that moves a goal forward.</Empty>
            ) : (
              <div className="space-y-1">
                {priorities.map((p, i) => {
                  const task = db.tasks.find((t) => t.id === p.taskId);
                  return (
                    <div key={p.key} className="flex items-center gap-3 rounded-2xl bg-surface-2 px-3 py-2.5">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-fg">{i + 1}</span>
                      <div className="min-w-0 flex-1">
                        {task ? <TaskRow task={task} /> : (
                          <div className="px-2">
                            <div className="flex items-center gap-2 text-sm font-medium text-ink"><AreaDot area={p.area} /> {p.title} <Badge tone="accent">Suggested</Badge></div>
                          </div>
                        )}
                        <div className="truncate px-2 text-xs text-muted">{p.reason}</div>
                      </div>
                      {!task && <Button size="sm" onClick={() => planSuggested(p.title, p.area)}><Plus size={13} /> Plan it</Button>}
                    </div>
                  );
                })}
                {otherTasks.length > 0 && <div className="px-2 pb-1 pt-3 text-xs font-medium text-muted">Also today</div>}
                {otherTasks.map((t) => <TaskRow key={t.id} task={t} showDate={t.date !== today} />)}
              </div>
            )}
          </Card>

          {events.length > 0 && (
            <Card title="Schedule">
              <ul className="space-y-1">
                {events.map((e) => (
                  <li key={e.id} className="flex items-center gap-3 rounded-xl px-2 py-1.5">
                    <span className="w-16 shrink-0 text-xs font-medium text-muted">{e.time ? fmtTime(e.time) : "All day"}</span>
                    <span className="h-8 w-1 rounded-full bg-accent/50" />
                    <span className="text-sm text-ink">{e.title}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        <div className="space-y-5">
          <FocusCard />

          <Card title="Routines" action={<span className="text-xs text-muted">{habits.filter((h) => h.done).length}/{habits.length}</span>}>
            {habits.length === 0 ? <Empty>No routines today.</Empty> : (
              <ul className="space-y-0.5">
                {habits.map((h) => (
                  <li key={h.id}>
                    <label className="flex cursor-pointer items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-surface-2">
                      <input type="checkbox" checked={h.done} onChange={() => toggleHabit(h.refId, today)} className="h-4 w-4 accent-[var(--accent)]" />
                      <AreaDot area={h.area} />
                      <span className={cx("text-sm", h.done ? "text-muted line-through" : "text-ink")}>{h.title}</span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {notes.length > 0 && (
            <Card title="Needs attention">
              <ul className="space-y-1">
                {notes.map((n) => (
                  <li key={n.id}>
                    <Link href={n.href} className="flex gap-2.5 rounded-xl px-2 py-1.5 hover:bg-surface-2">
                      <span className={cx("mt-1.5 h-2 w-2 shrink-0 rounded-full", n.level === "urgent" ? "bg-danger" : "bg-warn")} />
                      <span className="min-w-0">
                        <span className="block truncate text-sm text-ink">{n.title}</span>
                        {n.detail && <span className="block truncate text-xs text-muted">{n.detail}</span>}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="This month's goals" className="lg:col-span-2" action={<Link href="/goals" className="text-xs font-medium text-accent hover:underline">All goals</Link>}>
          {monthly.length === 0 ? <Empty>No monthly goals yet.</Empty> : (
            <div className="grid gap-4 sm:grid-cols-2">
              {monthly.map((g) => {
                const p = goalProgress(db, g, today);
                const behind = p.pct + 10 < expectedPct(g, today);
                return (
                  <div key={g.id}>
                    <div className="mb-1.5 flex justify-between gap-2 text-sm"><span className="truncate text-ink">{g.title}</span><span className={cx("shrink-0 text-xs", behind ? "text-warn" : "text-muted")}>{p.label}</span></div>
                    <Progress value={p.pct} tone={behind ? "warn" : "accent"} />
                  </div>
                );
              })}
            </div>
          )}
        </Card>
        <Card title="Insights" action={<Link href="/insights" className="text-xs font-medium text-accent hover:underline">Weekly view</Link>}>
          {insights.length === 0 ? <Empty>Nothing to flag yet.</Empty> : (
            <ul className="space-y-3">
              {insights.map((i) => (
                <li key={i.id} className="flex gap-2.5">
                  {i.kind === "warning" ? <AlertTriangle size={16} className="mt-0.5 shrink-0 text-warn" /> : i.kind === "positive" ? <ThumbsUp size={16} className="mt-0.5 shrink-0 text-success" /> : <Lightbulb size={16} className="mt-0.5 shrink-0 text-info" />}
                  <div>
                    <div className="text-sm font-medium text-ink">{i.title}</div>
                    <div className="text-xs text-muted">{i.detail}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
