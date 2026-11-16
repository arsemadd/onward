"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useDB } from "@/components/StoreProvider";
import { Button, Card, Label, PageHeader, Stat, Textarea, cx } from "@/components/ui";
import { addDays, fmtDate, fmtMin, nowIso, startOfWeek, uid } from "@/lib/dates";
import { DIMENSIONS, dailyAssessment, isOpen, weeklyReview, weeklyTrend } from "@/lib/engine";
import type { Review } from "@/lib/types";

const DIM_HELP: Record<string, string> = {
  consistency: "Maintaining important routines",
  execution: "Completing meaningful work",
  growth: "Skills and capabilities improving",
  wellbeing: "Taking care of body and mind",
  fulfilment: "Space for faith, people and experiences",
};

function List({ title, items, tone }: { title: string; items: string[]; tone: string }) {
  return (
    <div>
      <div className={cx("mb-1 text-xs font-semibold uppercase tracking-wide", tone)}>{title}</div>
      {items.length ? <ul className="space-y-1 text-sm text-ink-2">{items.map((i) => <li key={i}>• {i}</li>)}</ul> : <p className="text-sm text-muted">—</p>}
    </div>
  );
}

function ReflectionForm({ kind, date, defaults }: { kind: Review["kind"]; date: string; defaults: { wentWell: string; attention: string; tomorrow: string } }) {
  const { db, upsert, updateSettings } = useDB();
  const existing = db.reviews.find((r) => r.kind === kind && r.date === date);
  const [wentWell, setWentWell] = useState(existing?.wentWell ?? defaults.wentWell);
  const [attention, setAttention] = useState(existing?.attention ?? defaults.attention);
  const [tomorrow, setTomorrow] = useState(existing?.tomorrow ?? defaults.tomorrow);
  const [energy, setEnergy] = useState(existing?.energy ?? 3);
  const [saved, setSaved] = useState(false);

  async function save() {
    await upsert("reviews", { id: existing?.id ?? uid(), kind, date, wentWell, attention, tomorrow, energy, createdAt: existing?.createdAt ?? nowIso() });
    if (kind === "weekly") await updateSettings({ lastWeeklyReview: date });
    setSaved(true);
  }

  return (
    <div className="grid gap-3">
      <Label text="What went well"><Textarea value={wentWell} onChange={(e) => setWentWell(e.target.value)} /></Label>
      <Label text="What needs attention"><Textarea value={attention} onChange={(e) => setAttention(e.target.value)} /></Label>
      <Label text={kind === "daily" ? "Tomorrow's adjustment" : "Next week's priorities"}><Textarea value={tomorrow} onChange={(e) => setTomorrow(e.target.value)} /></Label>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1 text-xs text-muted">
          Energy
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} onClick={() => setEnergy(n)} className={cx("h-7 w-7 rounded-md text-xs", energy >= n ? "bg-accent text-white" : "bg-sunken")}>{n}</button>
          ))}
        </div>
        <Button variant="primary" onClick={save}>{saved || existing ? "Saved ✓ — update" : "Save review"}</Button>
      </div>
    </div>
  );
}

export default function ReviewPage() {
  const { db, today, upsert } = useDB();
  const [tab, setTab] = useState<"daily" | "weekly">(new Date().getDay() === 0 ? "weekly" : "daily");
  const [date, setDate] = useState(today);
  const a = dailyAssessment(db, date);
  const w = weeklyReview(db, date);
  const trend = weeklyTrend(db, today);
  const unfinished = db.tasks.filter((t) => t.date === date && isOpen(t));

  return (
    <>
      <PageHeader
        title="Review"
        subtitle="Generated from your calendar, timers, tasks and tracked activity. You only confirm and adjust."
        actions={
          <div className="flex rounded-lg bg-sunken p-0.5">
            {(["daily", "weekly"] as const).map((t) => (
              <button key={t} onClick={() => setTab(t)} className={cx("rounded-md px-3 py-1 text-sm capitalize", tab === t ? "bg-surface shadow-sm" : "text-muted")}>{t}</button>
            ))}
          </div>
        }
      />

      <div className="mb-4 flex items-center gap-2">
        <Button variant="ghost" onClick={() => setDate(addDays(date, tab === "daily" ? -1 : -7))}><ChevronLeft size={14} /></Button>
        <span className="text-sm font-medium">{tab === "daily" ? fmtDate(date, { weekday: "long", month: "long", day: "numeric" }) : `Week of ${fmtDate(startOfWeek(date), { month: "long", day: "numeric" })}`}</span>
        <Button variant="ghost" disabled={date >= today} onClick={() => setDate(addDays(date, tab === "daily" ? 1 : 7) > today ? today : addDays(date, tab === "daily" ? 1 : 7))}><ChevronRight size={14} /></Button>
      </div>

      {tab === "daily" ? (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card title="Your daily assessment">
            <div className="mb-4 grid grid-cols-3 gap-4">
              <Stat label="Tasks" value={`${a.stats.tasksDone}/${a.stats.tasksPlanned}`} />
              <Stat label="Routines" value={`${a.stats.habitsDone}/${a.stats.habitsDue}`} />
              <Stat label="Focus" value={fmtMin(a.stats.focusMin)} />
              <Stat label="Applications" value={a.stats.appsTarget ? `${a.stats.appsSubmitted}/${a.stats.appsTarget}` : a.stats.appsSubmitted} />
              <Stat label="Learning" value={fmtMin(a.stats.learningMin)} />
              <Stat label="Distraction" value={fmtMin(a.stats.distractionMin)} />
            </div>
            <div className="space-y-4">
              <List title="What went well" items={a.wentWell} tone="text-success" />
              <List title="What needs attention" items={a.attention} tone="text-warn" />
              <List title="Tomorrow's adjustment" items={a.tomorrow} tone="text-accent" />
            </div>
            {unfinished.length > 0 && (
              <Button className="mt-4" onClick={() => upsert("tasks", unfinished.map((t) => ({ ...t, date: addDays(date, 1), deferrals: t.deferrals + 1 })))}>
                Carry {unfinished.length} unfinished to tomorrow
              </Button>
            )}
          </Card>
          <Card title="Your reflection">
            <ReflectionForm key={date} kind="daily" date={date} defaults={{ wentWell: a.wentWell.join("\n"), attention: a.attention.join("\n"), tomorrow: a.tomorrow.join("\n") }} />
          </Card>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card title="The week in numbers">
            <div className="grid grid-cols-3 gap-4">
              <Stat label="Focus" value={fmtMin(w.focusMin)} />
              <Stat label="Tasks done" value={w.tasksDone} sub={`${w.outputTasks} outputs · ${w.consumeTasks} consuming`} />
              <Stat label="Applications" value={w.apps} sub={`target ${db.settings.weeklyApplicationsTarget}`} />
              <Stat label="Routines" value={w.habitRate === null ? "—" : `${Math.round(w.habitRate * 100)}%`} />
              <Stat label="Response rate" value={`${w.funnel.responseRate}%`} />
              <Stat label="Outputs built" value={w.outputs.length} />
            </div>
            {Object.keys(w.byArea).length > 0 && (
              <div className="mt-4 space-y-1">
                {Object.entries(w.byArea).sort((x, y) => y[1] - x[1]).map(([area, m]) => (
                  <div key={area} className="flex items-center gap-2 text-xs">
                    <span className="w-24 capitalize text-muted">{area}</span>
                    <div className="h-3 flex-1 overflow-hidden rounded bg-sunken"><div className="h-full bg-accent" style={{ width: `${(m / Math.max(1, w.focusMin)) * 100}%` }} /></div>
                    <span className="w-12 text-right">{fmtMin(m)}</span>
                  </div>
                ))}
              </div>
            )}
            {w.funnel.leak && <p className="mt-4 rounded-lg bg-warn-soft p-3 text-sm text-warn">{w.funnel.leak}</p>}
            <div className="mt-4"><List title="Suggested priorities" items={w.nextPriorities} tone="text-accent" /></div>
          </Card>

          <Card title="Five dimensions · trend">
            <p className="mb-3 text-xs text-muted">Trends, not a daily score. Improvement can mean doing less, better.</p>
            <div className="space-y-3">
              {DIMENSIONS.map((d) => {
                const values = trend.map((t) => t.scores[d]);
                const cur = values[values.length - 1];
                const prev = values[values.length - 2];
                const delta = cur !== null && prev !== null ? cur - prev : null;
                return (
                  <div key={d} className="flex items-center gap-3">
                    <div className="w-28">
                      <div className="text-sm font-medium capitalize">{d}</div>
                      <div className="text-[10px] text-muted">{DIM_HELP[d]}</div>
                    </div>
                    <div className="flex h-10 flex-1 items-end gap-1">
                      {values.map((v, i) => (
                        <div key={i} title={`Week of ${trend[i].week}: ${v ?? "no data"}`} className={cx("flex-1 rounded-t", v === null ? "bg-sunken" : i === values.length - 1 ? "bg-accent" : "bg-accent/40")} style={{ height: `${v === null ? 8 : Math.max(8, v)}%` }} />
                      ))}
                    </div>
                    <div className="w-16 text-right text-sm">
                      {cur ?? "—"}
                      {delta !== null && delta !== 0 && <span className={cx("ml-1 text-xs", delta > 0 ? "text-success" : "text-danger")}>{delta > 0 ? "▲" : "▼"}{Math.abs(delta)}</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          <Card className="lg:col-span-2" title="Weekly reflection">
            <ReflectionForm
              key={startOfWeek(date)}
              kind="weekly"
              date={startOfWeek(date)}
              defaults={{
                wentWell: [w.apps ? `${w.apps} applications submitted` : "", w.outputs.length ? `Built: ${w.outputs.join(", ")}` : "", w.focusMin ? `${fmtMin(w.focusMin)} of focused work` : ""].filter(Boolean).join("\n"),
                attention: w.goalsBehind.map((g) => `${g.goal.title} is behind (${g.p.label})`).join("\n"),
                tomorrow: w.nextPriorities.join("\n"),
              }}
            />
          </Card>
        </div>
      )}
    </>
  );
}
