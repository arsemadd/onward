import { addDays, fmtDate, fmtMin, inRange, startOfWeek } from "./dates";
import { activityMinutes, appsSubmittedIn, dimensionScores, doneTasksIn, focusMinutes, habitRate, sessionsIn, DIMENSIONS, type DimensionScores } from "./engine";
import { AREAS, type ActivityCategory, type Area, type DB } from "./types";

export interface Period {
  from: string;
  to: string;
}

export interface Metric {
  id: string;
  label: string;
  now: number;
  prev: number;
  unit: "min" | "count" | "pct";
  goodWhen: "up" | "down";
}

const WORK_AREAS: Area[] = ["career", "learning", "finance"];
const CATEGORIES: ActivityCategory[] = ["career", "work", "learning", "neutral", "distraction"];

function lifeMinutes(db: DB, p: Period, areas?: Area[]) {
  return db.lifeLogs.filter((l) => inRange(l.date, p.from, p.to) && (!areas || areas.includes(l.area))).reduce((s, l) => s + (l.minutes ?? 0), 0);
}

function summarize(db: DB, p: Period) {
  const sessions = sessionsIn(db, p.from, p.to);
  const done = doneTasksIn(db, p.from, p.to);
  const act = activityMinutes(db, p.from, p.to);
  return {
    focus: focusMinutes(db, p.from, p.to),
    sessions: sessions.length,
    tasksDone: done.length,
    outputs: done.filter((t) => t.kind === "output").length,
    apps: appsSubmittedIn(db, p.from, p.to).length,
    routines: Math.round((habitRate(db, p.from, p.to) ?? 0) * 100),
    learning: focusMinutes(db, p.from, p.to, "learning"),
    distraction: Math.round(act.byCategory.distraction ?? 0),
    distractions: sessions.reduce((s, x) => s + x.distractions, 0),
    life: lifeMinutes(db, p),
    byCategory: act.byCategory,
  };
}

/**
 * This week so far against the same number of days last week, so a Wednesday
 * is never compared with a full seven days.
 */
export function weekCompare(db: DB, today: string) {
  const weekStart = startOfWeek(today);
  const daysIn = Math.round((Date.parse(today) - Date.parse(weekStart)) / 86_400_000) + 1;
  const cur: Period = { from: weekStart, to: today };
  const prev: Period = { from: addDays(weekStart, -7), to: addDays(weekStart, daysIn - 8) };
  const a = summarize(db, cur);
  const b = summarize(db, prev);

  const metrics: Metric[] = [
    { id: "focus", label: "Focus time", now: a.focus, prev: b.focus, unit: "min", goodWhen: "up" },
    { id: "tasks", label: "Tasks completed", now: a.tasksDone, prev: b.tasksDone, unit: "count", goodWhen: "up" },
    { id: "routines", label: "Routine completion", now: a.routines, prev: b.routines, unit: "pct", goodWhen: "up" },
    { id: "apps", label: "Applications sent", now: a.apps, prev: b.apps, unit: "count", goodWhen: "up" },
    { id: "learning", label: "Learning time", now: a.learning, prev: b.learning, unit: "min", goodWhen: "up" },
    { id: "distraction", label: "Distracting browsing", now: a.distraction, prev: b.distraction, unit: "min", goodWhen: "down" },
  ];

  const byArea = AREAS.map((ar) => ({ area: ar.id, label: ar.label, now: focusMinutes(db, cur.from, cur.to, ar.id), prev: focusMinutes(db, prev.from, prev.to, ar.id) })).filter((r) => r.now || r.prev);
  const byCategory = CATEGORIES.map((c) => ({ category: c, now: Math.round(a.byCategory[c] ?? 0), prev: Math.round(b.byCategory[c] ?? 0) })).filter((r) => r.now || r.prev);

  const daily = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(weekStart, i);
    const ld = addDays(d, -7);
    return { date: d, label: fmtDate(d, { weekday: "short" }), now: d <= today ? focusMinutes(db, d, d) : null, prev: focusMinutes(db, ld, ld) };
  });

  const weekEnd = addDays(weekStart, 6);
  const planned = db.tasks.filter((t) => t.date && inRange(t.date, weekStart, weekEnd));
  const plannedDone = planned.filter((t) => t.status === "done").length;

  const workMin = WORK_AREAS.reduce((s, ar) => s + focusMinutes(db, cur.from, cur.to, ar), 0);
  const personalMin = focusMinutes(db, cur.from, cur.to) - workMin + a.life;

  const dims = { now: dimensionScores(db, cur.from, cur.to), prev: dimensionScores(db, prev.from, prev.to) };

  return {
    cur,
    prev,
    daysIn,
    metrics,
    byArea,
    byCategory,
    daily,
    tasks: { planned: planned.length, done: plannedDone, pct: planned.length ? Math.round((plannedDone / planned.length) * 100) : 0 },
    balance: { work: workMin, personal: personalMin, workPct: workMin + personalMin ? Math.round((workMin / (workMin + personalMin)) * 100) : 0 },
    dims,
    takeaways: takeaways(metrics, dims, workMin, personalMin, daysIn),
  };
}

/** On the first day of the week today is still in progress, so only positive swings are reported. */
function takeaways(metrics: Metric[], dims: { now: DimensionScores; prev: DimensionScores }, work: number, personal: number, daysIn: number): string[] {
  const out: { text: string; weight: number }[] = [];
  const early = daysIn < 2;
  for (const m of metrics) {
    if (!m.now && !m.prev) continue;
    const diff = m.now - m.prev;
    const rel = m.prev ? diff / m.prev : 1;
    if (Math.abs(rel) < 0.15 || (m.unit === "min" && Math.abs(diff) < 20) || (m.unit !== "min" && Math.abs(diff) < 2 && m.unit !== "pct") || (m.unit === "pct" && Math.abs(diff) < 10)) continue;
    const good = m.goodWhen === "up" ? diff > 0 : diff < 0;
    if (early && !good) continue;
    const amount = m.unit === "min" ? fmtMin(Math.abs(diff)) : m.unit === "pct" ? `${Math.abs(diff)} points` : String(Math.abs(diff));
    out.push({ text: `${m.label} is ${diff > 0 ? "up" : "down"} ${amount} on last week${good ? "." : " — worth a look."}`, weight: Math.abs(rel) + (good ? 0 : 0.5) });
  }
  const drops = DIMENSIONS.filter((d) => dims.now[d] !== null && dims.prev[d] !== null && dims.now[d]! + 15 <= dims.prev[d]!);
  if (drops.length && !early) out.push({ text: `${drops.map((d) => d[0].toUpperCase() + d.slice(1)).join(" and ")} slipped compared with last week.`, weight: 1.2 });
  if (work + personal >= 300 && work / (work + personal) > 0.85) out.push({ text: "Almost all tracked time went to work. Protect at least one block for health or people.", weight: 1 });
  return out.sort((a, b) => b.weight - a.weight).slice(0, 3).map((x) => x.text);
}
