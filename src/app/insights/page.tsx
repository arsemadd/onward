"use client";

import { AlertTriangle, Lightbulb, Sparkles, ThumbsUp } from "lucide-react";
import { useDB } from "@/components/StoreProvider";
import { AreaDot, Badge, Card, Delta, Empty, PageHeader, Progress, Ring, Select, cx } from "@/components/ui";
import { weekCompare, type Metric } from "@/lib/compare";
import { fmtDate, fmtMin } from "@/lib/dates";
import { DIMENSIONS, activityMinutes, expectedPct, goalProgress, patterns } from "@/lib/engine";
import type { ActivityCategory } from "@/lib/types";

const CATS: Record<ActivityCategory, { label: string; color: string }> = {
  career: { label: "Career", color: "bg-warm-deep" },
  work: { label: "Work", color: "bg-warm" },
  learning: { label: "Learning", color: "bg-info" },
  neutral: { label: "Neutral", color: "bg-faint" },
  distraction: { label: "Distraction", color: "bg-danger" },
};

const fmtMetric = (m: Pick<Metric, "unit">, n: number) => (m.unit === "min" ? fmtMin(n) : m.unit === "pct" ? `${n}%` : String(n));

export default function InsightsPage() {
  const { db, today, upsert, updateSettings } = useDB();
  const w = weekCompare(db, today);
  const all = patterns(db, today);
  const goals = db.goals.filter((g) => g.status === "active" && g.level === "monthly");
  const maxDaily = Math.max(30, ...w.daily.map((d) => Math.max(d.now ?? 0, d.prev)));
  const { byDomain } = activityMinutes(db, w.cur.from, w.cur.to);
  const domains = Object.entries(byDomain).sort((a, b) => b[1].minutes - a[1].minutes).slice(0, 10);
  const lastSeen = db.activity.length ? db.activity[db.activity.length - 1].end : null;
  const rangeLabel = w.daysIn === 1 ? "Monday" : `${fmtDate(w.cur.from, { weekday: "short" })}–${fmtDate(w.cur.to, { weekday: "short" })}`;

  async function recategorize(domain: string, category: ActivityCategory) {
    await updateSettings({ domainCategories: { ...db.settings.domainCategories, [domain]: category } });
    const changed = db.activity.filter((a) => a.domain === domain && a.category !== category).map((a) => ({ ...a, category }));
    if (changed.length) await upsert("activity", changed);
  }

  return (
    <>
      <PageHeader eyebrow="Weekly comparison" title="Insights" subtitle={`This week so far (${rangeLabel}) against the same days last week — feedback, not surveillance.`} />

      <div className="grid gap-5 lg:grid-cols-3">
        <Card tone="warm" className="lg:col-span-3" padded={false}>
          <div className="flex flex-col gap-5 p-5 sm:p-6 lg:flex-row lg:items-center">
            <div className="flex items-start gap-3 lg:w-80">
              <Sparkles size={18} className="mt-0.5 shrink-0 text-warm-deep" />
              <div>
                <div className="font-semibold text-ink">What changed this week</div>
                {w.takeaways.length === 0 ? <p className="mt-1 text-sm text-ink-2">Steady week so far — no big swings against last week.</p> : (
                  <ul className="mt-1 space-y-1 text-sm text-ink-2">{w.takeaways.map((t) => <li key={t}>{t}</li>)}</ul>
                )}
              </div>
            </div>
            <div className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-3">
              {w.metrics.map((m) => (
                <div key={m.id} className="rounded-2xl bg-surface/80 p-3">
                  <div className="truncate text-[11px] text-muted">{m.label}</div>
                  <div className="mt-0.5 text-xl font-semibold tracking-tight text-ink">{fmtMetric(m, m.now)}</div>
                  <Delta value={m.now - m.prev} format={(n) => fmtMetric(m, n)} goodWhen={m.goodWhen} />
                </div>
              ))}
            </div>
          </div>
        </Card>

        <Card title="Time trends">
          {w.byArea.length === 0 ? <Empty>Focus sessions will show up here by area.</Empty> : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted"><th className="pb-2 font-medium">Area</th><th className="pb-2 text-right font-medium">Time</th><th className="pb-2 text-right font-medium">Change</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {w.byArea.map((r) => (
                  <tr key={r.area}>
                    <td className="py-2"><span className="flex items-center gap-2 text-ink"><AreaDot area={r.area} /> {r.label}</span></td>
                    <td className="py-2 text-right tabular-nums text-ink-2">{fmtMin(r.now)}</td>
                    <td className="py-2 text-right"><Delta value={r.now - r.prev} format={fmtMin} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>

        <Card title="Task progress">
          <div className="flex flex-col items-center gap-3 py-2">
            <Ring value={w.tasks.pct} size={150} stroke={14} tone="warm" track="var(--warm-soft)">
              <div className="text-3xl font-semibold text-ink">{w.tasks.pct}%</div>
              <div className="text-xs text-muted">of planned</div>
            </Ring>
            <div className="text-sm text-ink-2">{w.tasks.planned ? `${w.tasks.done} of ${w.tasks.planned} tasks planned this week are done` : "No tasks scheduled this week yet"}</div>
          </div>
        </Card>

        <Card title="Goals progress">
          {goals.length === 0 ? <Empty>No monthly goals yet.</Empty> : (
            <div className="space-y-3.5">
              {goals.map((g) => {
                const p = goalProgress(db, g, today);
                const exp = expectedPct(g, today);
                return (
                  <div key={g.id}>
                    <div className="mb-1 flex justify-between gap-2 text-sm"><span className="truncate text-ink">{g.title}</span><span className="shrink-0 text-xs text-muted">{p.pct}%</span></div>
                    <div className="relative">
                      <Progress value={p.pct} tone={p.pct + 10 < exp ? "danger" : "warm"} className="h-2" />
                      <span className="absolute top-[-2px] h-3 w-0.5 rounded bg-ink/40" style={{ left: `${exp}%` }} title={`Expected by now: ${exp}%`} />
                    </div>
                  </div>
                );
              })}
              <p className="text-[11px] text-faint">The tick marks where you&rsquo;d expect to be by today.</p>
            </div>
          )}
        </Card>

        <Card title="Daily focus" className="lg:col-span-2" action={<div className="flex items-center gap-3 text-xs text-muted"><span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-warm" />This week</span><span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-warm/30" />Last week</span></div>}>
          <div className="flex h-44 items-end gap-3">
            {w.daily.map((d) => (
              <div key={d.date} className="flex h-full flex-1 flex-col items-center gap-1.5">
                <div className="flex w-full flex-1 items-end justify-center gap-1">
                  <div className="w-1/3 max-w-5 rounded-t-md bg-warm/30" style={{ height: `${(d.prev / maxDaily) * 100}%` }} title={`Last ${d.label}: ${fmtMin(d.prev)}`} />
                  <div className={cx("w-1/3 max-w-5 rounded-t-md", d.now === null ? "bg-transparent" : "bg-warm")} style={{ height: `${((d.now ?? 0) / maxDaily) * 100}%` }} title={d.now === null ? "" : `${d.label}: ${fmtMin(d.now)}`} />
                </div>
                <span className={cx("text-xs", d.date === today ? "font-semibold text-ink" : "text-muted")}>{d.label}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card title="Balance">
          {w.balance.work + w.balance.personal === 0 ? <Empty>Balance appears once you log focus sessions or health, faith and people time this week.</Empty> : (
          <div className="flex items-center gap-5">
            <Ring value={w.balance.workPct} size={130} stroke={14} tone="warm" track="var(--accent)">
              <div className="text-xs text-muted">Work</div>
              <div className="text-2xl font-semibold text-ink">{w.balance.workPct}%</div>
            </Ring>
            <div className="space-y-2 text-sm">
              <div className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-warm" /> Work <span className="text-muted">{fmtMin(w.balance.work)}</span></div>
              <div className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-accent" /> Personal <span className="text-muted">{fmtMin(w.balance.personal)}</span></div>
              <p className="max-w-40 text-xs text-faint">Focus sessions plus logged health, faith and people time.</p>
            </div>
          </div>
          )}
        </Card>

        <Card title="Five dimensions">
          <div className="space-y-3">
            {DIMENSIONS.map((d) => {
              const now = w.dims.now[d];
              const prev = w.dims.prev[d];
              return (
                <div key={d}>
                  <div className="mb-1 flex items-center justify-between text-sm">
                    <span className="capitalize text-ink">{d}</span>
                    <span className="flex items-center gap-2"><span className="tabular-nums text-ink-2">{now ?? "—"}</span>{now !== null && prev !== null && <Delta value={now - prev} />}</span>
                  </div>
                  <Progress value={now ?? 0} tone="warm" />
                </div>
              );
            })}
          </div>
        </Card>

        <Card title="Time & focus breakdown" className="lg:col-span-2" action={<span className="text-xs text-faint">{lastSeen ? `Extension synced ${new Date(lastSeen).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}` : "Browser extension not connected"}</span>}>
          {w.byCategory.length === 0 ? <Empty>Install the Daymark Chrome extension (see Settings) to compare browsing time week over week.</Empty> : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted"><th className="pb-2 font-medium">Category</th><th className="pb-2 text-right font-medium">This week</th><th className="pb-2 text-right font-medium">Last week</th><th className="pb-2 text-right font-medium">Change</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {w.byCategory.map((r) => (
                  <tr key={r.category}>
                    <td className="py-2"><span className="flex items-center gap-2 text-ink"><span className={cx("h-2.5 w-2.5 rounded-full", CATS[r.category].color)} />{CATS[r.category].label}</span></td>
                    <td className="py-2 text-right tabular-nums text-ink-2">{fmtMin(r.now)}</td>
                    <td className="py-2 text-right tabular-nums text-muted">{fmtMin(r.prev)}</td>
                    <td className="py-2 text-right"><Delta value={r.now - r.prev} format={fmtMin} goodWhen={r.category === "distraction" || r.category === "neutral" ? "down" : "up"} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>

        <Card title="Patterns Daymark noticed" className="lg:col-span-3">
          {all.length === 0 ? <Empty>Patterns emerge after a week of focus sessions, routines and tasks.</Empty> : (
            <div className="grid gap-3 md:grid-cols-2">
              {all.map((i) => (
                <div key={i.id} className="flex gap-3 rounded-2xl bg-surface-2 p-3.5">
                  {i.kind === "warning" ? <AlertTriangle size={17} className="mt-0.5 shrink-0 text-warn" /> : i.kind === "positive" ? <ThumbsUp size={17} className="mt-0.5 shrink-0 text-success" /> : <Lightbulb size={17} className="mt-0.5 shrink-0 text-info" />}
                  <div>
                    <div className="text-sm font-medium text-ink">{i.title}</div>
                    <div className="text-xs text-muted">{i.detail}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {domains.length > 0 && (
          <Card title="Top sites this week" className="lg:col-span-3">
            <div className="divide-y divide-line">
              {domains.map(([domain, v]) => (
                <div key={domain} className="flex items-center gap-3 py-2 text-sm">
                  <span className="min-w-0 flex-1 truncate text-ink">{domain}</span>
                  <div className="hidden h-2 w-40 overflow-hidden rounded-full bg-sunken sm:block"><div className={cx("h-full rounded-full", CATS[v.category as ActivityCategory]?.color)} style={{ width: `${(v.minutes / domains[0][1].minutes) * 100}%` }} /></div>
                  <span className="w-16 text-right tabular-nums text-muted">{fmtMin(v.minutes)}</span>
                  <Select className="h-8 w-32 py-0 text-xs" value={v.category} onChange={(e) => recategorize(domain, e.target.value as ActivityCategory)} options={Object.entries(CATS).map(([id, c]) => ({ value: id, label: c.label }))} />
                  {v.category === "distraction" && <Badge tone="danger">distracting</Badge>}
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>
    </>
  );
}
