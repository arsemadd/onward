"use client";

import { useState } from "react";
import { BookOpen, Dumbbell, Trash2, Users } from "lucide-react";
import { HabitWeek } from "@/components/habits";
import { useDB } from "@/components/StoreProvider";
import { Button, Card, Empty, Input, PageHeader, Select, Stat, Textarea } from "@/components/ui";
import { addDays, fmtDate, fmtMin, nowIso, startOfWeek, uid } from "@/lib/dates";
import type { LifeArea } from "@/lib/types";

const SECTIONS: { area: LifeArea; title: string; icon: typeof BookOpen; types: string[]; valueLabel?: Record<string, string>; placeholder: string }[] = [
  { area: "spiritual", title: "Spiritual life", icon: BookOpen, types: ["Bible reading", "Prayer", "Study notes", "Church", "Reflection"], placeholder: "Passage, insight or prayer focus…" },
  { area: "health", title: "Physical health", icon: Dumbbell, types: ["Workout", "Walk", "Cooking", "Sleep", "Nutrition"], valueLabel: { Sleep: "hours" }, placeholder: "Exercises, meal, how you felt…" },
  { area: "relationships", title: "Relationships & experiences", icon: Users, types: ["Friend meeting", "Family time", "Church community", "Event", "Experience"], placeholder: "Who, where, what you did…" },
];

function Section({ area, title, icon: Icon, types, valueLabel, placeholder }: (typeof SECTIONS)[number]) {
  const { db, today, upsert, remove } = useDB();
  const [type, setType] = useState(types[0]);
  const [minutes, setMinutes] = useState("");
  const [value, setValue] = useState("");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(today);

  const habits = db.habits.filter((h) => h.active && h.area === area);
  const logs = db.lifeLogs.filter((l) => l.area === area).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const week = logs.filter((l) => l.date >= startOfWeek(today));
  const weekMin = week.reduce((s, l) => s + (l.minutes ?? 0), 0);
  const sleep = logs.filter((l) => l.type === "Sleep" && l.date >= addDays(today, -6) && l.value);
  const unit = valueLabel?.[type];

  async function log(e: React.FormEvent) {
    e.preventDefault();
    await upsert("lifeLogs", { id: uid(), area, type, date, minutes: minutes ? Number(minutes) : undefined, value: value ? Number(value) : undefined, note: note.trim() || undefined, createdAt: nowIso() });
    setMinutes(""); setValue(""); setNote("");
  }

  return (
    <Card title={<span className="flex items-center gap-2"><Icon size={14} /> {title}</span>}>
      <div className="mb-4 grid grid-cols-2 gap-4">
        <Stat label="This week" value={`${week.length} entries`} sub={weekMin ? fmtMin(weekMin) : undefined} />
        {area === "health" && <Stat label="Avg sleep (7d)" value={sleep.length ? `${(sleep.reduce((s, l) => s + (l.value ?? 0), 0) / sleep.length).toFixed(1)}h` : "—"} />}
      </div>

      {habits.length > 0 && (
        <div className="mb-4 space-y-2">
          {habits.map((h) => (
            <div key={h.id} className="flex items-center justify-between gap-2">
              <span className="text-sm text-ink-2">{h.title}</span>
              <HabitWeek habit={h} end={today} />
            </div>
          ))}
        </div>
      )}

      <form onSubmit={log} className="space-y-2 rounded-xl bg-surface-2 p-3">
        <div className="grid grid-cols-[1fr_8rem] gap-2">
          <Select value={type} onChange={(e) => setType(e.target.value)} options={types.map((t) => ({ value: t, label: t }))} />
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-2">
          {unit ? <Input type="number" step="0.5" placeholder={unit} value={value} onChange={(e) => setValue(e.target.value)} /> : <Input type="number" placeholder="minutes" value={minutes} onChange={(e) => setMinutes(e.target.value)} />}
          <Button type="submit" variant="primary">Log</Button>
        </div>
        <Textarea className="min-h-14" placeholder={placeholder} value={note} onChange={(e) => setNote(e.target.value)} />
      </form>

      <div className="mt-3 max-h-64 space-y-1 overflow-y-auto">
        {logs.length === 0 ? <Empty>Nothing logged yet.</Empty> : logs.slice(0, 20).map((l) => (
          <div key={l.id} className="group flex gap-2 rounded-lg px-1 py-1 text-sm hover:bg-surface-2">
            <span className="w-16 shrink-0 text-xs text-muted">{fmtDate(l.date, { month: "short", day: "numeric" })}</span>
            <div className="min-w-0 flex-1">
              <span className="text-ink">{l.type}</span>
              {l.minutes ? <span className="text-xs text-muted"> · {fmtMin(l.minutes)}</span> : null}
              {l.value ? <span className="text-xs text-muted"> · {l.value}{valueLabel?.[l.type] ? ` ${valueLabel[l.type]}` : ""}</span> : null}
              {l.note && <div className="text-xs text-muted">{l.note}</div>}
            </div>
            <button onClick={() => remove("lifeLogs", l.id)} className="text-faint opacity-0 hover:text-danger group-hover:opacity-100"><Trash2 size={12} /></button>
          </div>
        ))}
      </div>
    </Card>
  );
}

export default function LifePage() {
  return (
    <>
      <PageHeader title="Life" subtitle="Faith, health and people are first-class goals. They share the calendar with your career, so work doesn't consume everything." />
      <div className="grid gap-5 lg:grid-cols-3">
        {SECTIONS.map((s) => <Section key={s.area} {...s} />)}
      </div>
    </>
  );
}
