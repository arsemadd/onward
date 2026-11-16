"use client";

import { useState } from "react";
import { BookOpen, Check, Dumbbell, Flame, Moon, Pause, Play, Plus, StickyNote, Trash2, Users, X } from "lucide-react";
import { useAppUI } from "@/components/AppUI";
import { useHabitToggle } from "@/components/habits";
import { useDB } from "@/components/StoreProvider";
import { AreaDot, Button, Card, Chip, Empty, Input, PageHeader, Select, cx } from "@/components/ui";
import { DAY_NAMES, addDays, fmtDate, fmtMin, nowIso, parseDate, startOfWeek, uid } from "@/lib/dates";
import { habitDone, habitRate, habitsDueOn } from "@/lib/engine";
import { LIFE_AREAS, habitForLog, streak, type LifeActivity } from "@/lib/life";
import type { Habit, LifeArea } from "@/lib/types";

const ICONS: Record<LifeArea, typeof BookOpen> = { spiritual: BookOpen, health: Dumbbell, relationships: Users };
const LIFE: LifeArea[] = ["spiritual", "health", "relationships"];
const isLife = (a: string): a is LifeArea => (LIFE as string[]).includes(a);
const MINUTES = [15, 30, 45, 60, 90];
const HOURS = [6, 7, 7.5, 8, 9];

/* ---------- quick log ---------- */

function QuickLog() {
  const { db, today, upsert } = useDB();
  const { toast } = useAppUI();
  const [area, setArea] = useState<LifeArea>("health");
  const section = LIFE_AREAS.find((s) => s.area === area)!;
  const [activity, setActivity] = useState<LifeActivity>(section.activities[0]);
  const [amount, setAmount] = useState<number | null>(null);
  const [custom, setCustom] = useState("");
  const [when, setWhen] = useState<"today" | "yesterday" | "other">("today");
  const [otherDate, setOtherDate] = useState(addDays(today, -2));
  const [note, setNote] = useState("");
  const [showNote, setShowNote] = useState(false);

  const date = when === "today" ? today : when === "yesterday" ? addDays(today, -1) : otherDate;
  const value = custom ? Number(custom) : amount;
  const label = `${activity.type}${value ? ` · ${activity.unit === "hours" ? `${value}h` : fmtMin(value)}` : ""}`;

  function pickArea(a: LifeArea) {
    setArea(a);
    setActivity(LIFE_AREAS.find((s) => s.area === a)!.activities[0]);
    setAmount(null);
    setCustom("");
  }

  async function log() {
    await upsert("lifeLogs", {
      id: uid(),
      area,
      type: activity.type,
      date,
      minutes: activity.unit === "min" && value ? value : undefined,
      value: activity.unit === "hours" && value ? value : undefined,
      note: note.trim() || undefined,
      createdAt: nowIso(),
    });
    const habit = habitForLog(db, area, activity.type, date);
    if (habit && !habitDone(db, habit.id, date)) {
      await upsert("habitLogs", { id: uid(), habitId: habit.id, date, done: true });
      toast(`Logged ${label} and checked off "${habit.title}"`);
    } else toast(`Logged ${label}`);
    setAmount(null);
    setCustom("");
    setNote("");
    setShowNote(false);
  }

  return (
    <Card title="Log something" className="lg:col-span-2">
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-2">
          {LIFE_AREAS.map((s) => {
            const Icon = ICONS[s.area];
            return (
              <button key={s.area} onClick={() => pickArea(s.area)} className={cx("flex items-center justify-center gap-2 rounded-2xl border px-3 py-3 text-sm font-medium transition-colors", area === s.area ? "border-accent bg-accent-soft text-accent" : "border-line text-ink-2 hover:bg-surface-2")}>
                <Icon size={16} /> {s.short}
              </button>
            );
          })}
        </div>

        <div>
          <div className="mb-1.5 text-xs font-medium text-muted">Activity</div>
          <div className="flex flex-wrap gap-1.5">
            {section.activities.map((a) => (
              <Chip key={a.type} active={activity.type === a.type} onClick={() => { setActivity(a); setAmount(null); setCustom(""); }}>
                {a.type === "Sleep" && <Moon size={12} />} {a.type}
              </Chip>
            ))}
          </div>
        </div>

        {activity.unit !== "none" && (
          <div>
            <div className="mb-1.5 text-xs font-medium text-muted">{activity.unit === "hours" ? "Hours slept" : "Duration"}</div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(activity.unit === "hours" ? HOURS : MINUTES).map((n) => (
                <Chip key={n} active={!custom && amount === n} onClick={() => { setAmount(amount === n ? null : n); setCustom(""); }}>
                  {activity.unit === "hours" ? `${n}h` : fmtMin(n)}
                </Chip>
              ))}
              <Input type="number" min={0} step={activity.unit === "hours" ? 0.5 : 5} placeholder={activity.unit === "hours" ? "other" : "other min"} value={custom} onChange={(e) => setCustom(e.target.value)} className="h-8 w-28 py-0 text-xs" />
            </div>
          </div>
        )}

        <div>
          <div className="mb-1.5 text-xs font-medium text-muted">When</div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Chip active={when === "today"} onClick={() => setWhen("today")}>Today</Chip>
            <Chip active={when === "yesterday"} onClick={() => setWhen("yesterday")}>Yesterday</Chip>
            <Chip active={when === "other"} onClick={() => setWhen("other")}>Other day</Chip>
            {when === "other" && <Input type="date" max={today} value={otherDate} onChange={(e) => setOtherDate(e.target.value)} className="h-8 w-40 py-0 text-xs" />}
          </div>
        </div>

        {showNote ? (
          <div className="relative">
            <textarea autoFocus value={note} onChange={(e) => setNote(e.target.value)} placeholder={section.placeholder} className="min-h-20 w-full rounded-2xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-faint focus:border-accent/60 focus:outline-none" />
            <button aria-label="Remove note" onClick={() => { setShowNote(false); setNote(""); }} className="absolute right-2 top-2 rounded-lg p-1 text-faint hover:text-ink"><X size={14} /></button>
          </div>
        ) : (
          <button onClick={() => setShowNote(true)} className="flex items-center gap-1.5 text-xs font-medium text-muted hover:text-ink"><StickyNote size={13} /> Add a note</button>
        )}

        <div className="flex items-center justify-between gap-3 border-t border-line pt-4">
          <span className="truncate text-sm text-muted">{label} · {when === "today" ? "today" : when === "yesterday" ? "yesterday" : fmtDate(date)}</span>
          <Button variant="primary" size="lg" className="h-11" onClick={log}><Check size={16} /> Log it</Button>
        </div>
      </div>
    </Card>
  );
}

/* ---------- today's routines ---------- */

function TodayRoutines() {
  const { db, today } = useDB();
  const toggle = useHabitToggle();
  const due = habitsDueOn(db, today).filter((h) => isLife(h.area));
  const done = due.filter((h) => habitDone(db, h.id, today)).length;

  return (
    <Card title="Today’s routines" action={<span className="text-xs font-medium text-muted">{done}/{due.length} done</span>}>
      {due.length === 0 ? <Empty>No routines due today. Add one below.</Empty> : (
        <div className="space-y-2">
          {due.map((h) => {
            const isDone = habitDone(db, h.id, today);
            const s = streak(db, h, today);
            return (
              <button key={h.id} onClick={() => toggle(h.id, today)} className={cx("flex w-full items-center gap-3 rounded-2xl border px-3.5 py-3 text-left transition-colors", isDone ? "border-transparent bg-mint" : "border-line hover:border-accent/50 hover:bg-surface-2")}>
                <span className={cx("flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 transition-colors", isDone ? "border-accent bg-accent text-accent-fg" : "border-line")}>{isDone && <Check size={15} strokeWidth={3} />}</span>
                <span className="min-w-0 flex-1">
                  <span className={cx("block truncate text-sm font-medium", isDone ? "text-ink-2" : "text-ink")}>{h.title}</span>
                  <span className="flex items-center gap-1.5 text-xs text-muted"><AreaDot area={h.area} /> {LIFE_AREAS.find((a) => a.area === h.area)?.short}{h.timeOfDay ? ` · ${h.timeOfDay}` : ""}</span>
                </span>
                {s > 1 && <span className="flex shrink-0 items-center gap-0.5 text-xs font-semibold text-warm"><Flame size={13} /> {s}</span>}
              </button>
            );
          })}
        </div>
      )}
    </Card>
  );
}

/* ---------- week summary ---------- */

function WeekSummary() {
  const { db, today } = useDB();
  const weekStart = startOfWeek(today);
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  return (
    <div className="grid gap-4 sm:grid-cols-3">
      {LIFE_AREAS.map((s) => {
        const Icon = ICONS[s.area];
        const logs = db.lifeLogs.filter((l) => l.area === s.area && l.date >= weekStart && l.date <= today);
        const minutes = logs.reduce((t, l) => t + (l.minutes ?? 0), 0);
        const rate = habitRate(db, weekStart, today, [s.area]);
        const sleep = s.area === "health" ? db.lifeLogs.filter((l) => l.type === "Sleep" && l.value && l.date >= addDays(today, -6)) : [];
        const active = new Set([...logs.map((l) => l.date), ...db.habitLogs.filter((hl) => hl.done && db.habits.find((h) => h.id === hl.habitId)?.area === s.area).map((hl) => hl.date)]);
        return (
          <div key={s.area} className="rounded-3xl border border-line bg-surface p-4 shadow-card">
            <div className="flex items-center gap-2 text-sm font-medium text-ink"><Icon size={15} className="text-muted" /> {s.short}</div>
            <div className="mt-3 flex items-end justify-between gap-2">
              <div>
                <div className="text-2xl font-semibold tracking-tight text-ink">{rate === null ? "—" : `${Math.round(rate * 100)}%`}</div>
                <div className="text-xs text-muted">routines this week</div>
              </div>
              <div className="text-right text-xs text-muted">
                <div><span className="font-semibold text-ink">{logs.length}</span> logged{minutes ? ` · ${fmtMin(minutes)}` : ""}</div>
                {s.area === "health" && <div>Sleep avg <span className="font-semibold text-ink">{sleep.length ? `${(sleep.reduce((t, l) => t + (l.value ?? 0), 0) / sleep.length).toFixed(1)}h` : "—"}</span></div>}
              </div>
            </div>
            <div className="mt-3 flex gap-1">
              {days.map((d) => (
                <span key={d} title={fmtDate(d)} className={cx("h-1.5 flex-1 rounded-full", d > today ? "bg-sunken/50" : active.has(d) ? "bg-accent" : "bg-sunken")} />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ---------- routine grid ---------- */

const PRESETS: { label: string; days: number[] }[] = [
  { label: "Every day", days: [0, 1, 2, 3, 4, 5, 6] },
  { label: "Weekdays", days: [1, 2, 3, 4, 5] },
  { label: "Weekends", days: [0, 6] },
];

function AddRoutine({ onDone }: { onDone: () => void }) {
  const { today, upsert } = useDB();
  const [title, setTitle] = useState("");
  const [area, setArea] = useState<LifeArea>("health");
  const [days, setDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [timeOfDay, setTimeOfDay] = useState<Habit["timeOfDay"] | "">("");

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !days.length) return;
    await upsert("habits", { id: uid(), title: title.trim(), area, days: [...days].sort(), timeOfDay: timeOfDay || undefined, active: true, startDate: today });
    onDone();
  }

  return (
    <form onSubmit={add} className="mt-3 space-y-3 rounded-2xl bg-surface-2 p-4">
      <div className="grid gap-2 sm:grid-cols-[1fr_9rem_9rem]">
        <Input autoFocus placeholder="e.g. Morning prayer, 20 min stretch, Call a friend" value={title} onChange={(e) => setTitle(e.target.value)} />
        <Select value={area} onChange={(e) => setArea(e.target.value as LifeArea)} options={LIFE_AREAS.map((s) => ({ value: s.area, label: s.short }))} />
        <Select value={timeOfDay ?? ""} onChange={(e) => setTimeOfDay(e.target.value as Habit["timeOfDay"] | "")} options={[{ value: "", label: "Any time" }, { value: "morning", label: "Morning" }, { value: "afternoon", label: "Afternoon" }, { value: "evening", label: "Evening" }]} />
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {PRESETS.map((p) => <Chip key={p.label} type="button" active={p.days.length === days.length && p.days.every((d) => days.includes(d))} onClick={() => setDays(p.days)}>{p.label}</Chip>)}
        <span className="mx-1 h-5 w-px bg-line" />
        {[1, 2, 3, 4, 5, 6, 0].map((d) => (
          <button key={d} type="button" onClick={() => setDays(days.includes(d) ? days.filter((x) => x !== d) : [...days, d])} className={cx("h-8 w-8 rounded-full text-xs font-medium", days.includes(d) ? "bg-accent text-accent-fg" : "border border-line text-muted")}>{DAY_NAMES[d][0]}</button>
        ))}
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onDone}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={!title.trim() || !days.length}>Add routine</Button>
      </div>
    </form>
  );
}

function RoutineGrid() {
  const { db, today, upsert, remove } = useDB();
  const toggle = useHabitToggle();
  const [adding, setAdding] = useState(false);
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const habits = db.habits.filter((h) => isLife(h.area));
  const active = habits.filter((h) => h.active).sort((a, b) => LIFE.indexOf(a.area as LifeArea) - LIFE.indexOf(b.area as LifeArea));
  const paused = habits.filter((h) => !h.active);

  return (
    <Card title="Routines · last 7 days" className="lg:col-span-2" action={!adding && <Button size="sm" variant="soft" onClick={() => setAdding(true)}><Plus size={13} /> Add routine</Button>}>
      {active.length === 0 && !adding ? <Empty>No routines yet. Add the habits you want to keep — prayer, gym, calling family.</Empty> : (
        <div className="-mx-2 overflow-x-auto">
          <table className="w-full min-w-[34rem] border-separate border-spacing-x-0 border-spacing-y-1 text-sm">
            <thead>
              <tr className="text-xs text-muted">
                <th className="px-2 pb-1 text-left font-medium">Routine</th>
                {days.map((d) => (
                  <th key={d} className="w-10 pb-1 text-center font-medium">
                    <div className={cx(d === today && "text-accent")}>{DAY_NAMES[parseDate(d).getDay()][0]}</div>
                    <div className={cx("text-[10px]", d === today ? "font-semibold text-accent" : "text-faint")}>{parseDate(d).getDate()}</div>
                  </th>
                ))}
                <th className="w-14 pb-1 text-center font-medium">Streak</th>
                <th className="w-16" />
              </tr>
            </thead>
            <tbody>
              {active.map((h) => {
                const s = streak(db, h, today);
                return (
                  <tr key={h.id} className="group">
                    <td className="rounded-l-xl px-2 py-1.5 group-hover:bg-surface-2">
                      <span className="flex items-center gap-2"><AreaDot area={h.area} /><span className="truncate text-ink">{h.title}</span></span>
                    </td>
                    {days.map((d) => {
                      const due = h.days.includes(parseDate(d).getDay()) && (!h.startDate || d >= h.startDate);
                      const done = habitDone(db, h.id, d);
                      return (
                        <td key={d} className="text-center group-hover:bg-surface-2">
                          <button
                            aria-label={`${h.title} on ${d}: ${done ? "done" : "not done"}`}
                            onClick={() => toggle(h.id, d)}
                            className={cx("mx-auto flex h-8 w-8 items-center justify-center rounded-full transition-colors", done ? "bg-accent text-accent-fg" : due ? (d < today ? "border-2 border-danger/30 hover:border-accent" : "border-2 border-line hover:border-accent") : "text-faint hover:bg-sunken")}
                          >
                            {done ? <Check size={14} strokeWidth={3} /> : !due ? "·" : null}
                          </button>
                        </td>
                      );
                    })}
                    <td className="text-center text-xs font-semibold group-hover:bg-surface-2">{s > 0 ? <span className="inline-flex items-center gap-0.5 text-warm"><Flame size={12} /> {s}</span> : <span className="text-faint">—</span>}</td>
                    <td className="rounded-r-xl pr-2 text-right group-hover:bg-surface-2">
                      <span className="inline-flex opacity-0 transition-opacity group-hover:opacity-100">
                        <button aria-label="Pause routine" title="Pause" onClick={() => upsert("habits", { ...h, active: false })} className="rounded-lg p-1.5 text-muted hover:bg-sunken hover:text-ink"><Pause size={13} /></button>
                        <button aria-label="Delete routine" title="Delete" onClick={() => confirm(`Delete "${h.title}" and its history?`) && remove("habits", h.id)} className="rounded-lg p-1.5 text-muted hover:bg-sunken hover:text-danger"><Trash2 size={13} /></button>
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="px-2 pt-1 text-[11px] text-faint">Tap any circle to check off a day. Red rings are missed days; dots are rest days.</p>
        </div>
      )}
      {adding && <AddRoutine onDone={() => setAdding(false)} />}
      {paused.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3 text-xs text-muted">
          Paused:
          {paused.map((h) => (
            <button key={h.id} onClick={() => upsert("habits", { ...h, active: true, startDate: today })} className="inline-flex items-center gap-1 rounded-full border border-line px-2.5 py-1 hover:border-accent hover:text-accent">
              <Play size={11} /> {h.title}
            </button>
          ))}
        </div>
      )}
    </Card>
  );
}

/* ---------- timeline ---------- */

function Timeline() {
  const { db, today, remove } = useDB();
  const [filter, setFilter] = useState<LifeArea | "all">("all");
  const logs = db.lifeLogs
    .filter((l) => filter === "all" || l.area === filter)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
    .slice(0, 40);
  const groups = logs.reduce<{ date: string; items: typeof logs }[]>((acc, l) => {
    const g = acc[acc.length - 1];
    if (g?.date === l.date) g.items.push(l);
    else acc.push({ date: l.date, items: [l] });
    return acc;
  }, []);
  const dayLabel = (d: string) => (d === today ? "Today" : d === addDays(today, -1) ? "Yesterday" : fmtDate(d, { weekday: "long", month: "short", day: "numeric" }));

  return (
    <Card title="Recent activity">
      <div className="mb-3 flex flex-wrap gap-1.5">
        <Chip active={filter === "all"} onClick={() => setFilter("all")}>All</Chip>
        {LIFE_AREAS.map((s) => <Chip key={s.area} active={filter === s.area} onClick={() => setFilter(s.area)}>{s.short}</Chip>)}
      </div>
      {groups.length === 0 ? <Empty>Nothing logged yet. Your entries appear here, grouped by day.</Empty> : (
        <div className="max-h-[32rem] space-y-4 overflow-y-auto pr-1">
          {groups.map((g) => (
            <div key={g.date}>
              <div className="mb-1 text-xs font-semibold text-muted">{dayLabel(g.date)}</div>
              <div className="space-y-0.5">
                {g.items.map((l) => {
                  const Icon = ICONS[l.area];
                  return (
                    <div key={l.id} className="group flex items-start gap-2.5 rounded-xl px-2 py-1.5 hover:bg-surface-2">
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent"><Icon size={12} /></span>
                      <div className="min-w-0 flex-1 text-sm">
                        <span className="text-ink">{l.type}</span>
                        {l.minutes ? <span className="text-muted"> · {fmtMin(l.minutes)}</span> : null}
                        {l.value ? <span className="text-muted"> · {l.value}h</span> : null}
                        {l.note && <div className="text-xs text-muted">{l.note}</div>}
                      </div>
                      <button aria-label="Delete entry" onClick={() => remove("lifeLogs", l.id)} className="rounded-lg p-1 text-faint opacity-0 hover:text-danger group-hover:opacity-100"><Trash2 size={12} /></button>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

export default function LifePage() {
  return (
    <>
      <PageHeader eyebrow="Faith · Health · People" title="Life" subtitle="Log in a few taps, check off routines, and see your week at a glance. These share the calendar with your career, so work doesn't consume everything." />
      <div className="space-y-5">
        <div className="grid gap-5 lg:grid-cols-3">
          <QuickLog />
          <TodayRoutines />
        </div>
        <WeekSummary />
        <div className="grid gap-5 lg:grid-cols-3">
          <RoutineGrid />
          <Timeline />
        </div>
      </div>
    </>
  );
}
