import {
  addDays,
  dateOf,
  DAY_NAMES,
  fmtDate,
  fmtMin,
  inRange,
  lastNDays,
  monthRange,
  parseDate,
  startOfWeek,
  todayStr,
  yearRange,
} from "./dates";
import { splitUrl } from "./reminders";
import type { Application, Area, DB, Goal, Habit, Task } from "./types";

/* ---------- primitives ---------- */

const dow = (date: string) => parseDate(date).getDay();
const pct = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 100) : 0);
const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

export const isOpen = (t: Task) => t.status === "todo" || t.status === "partial";

export function habitsDueOn(db: DB, date: string): Habit[] {
  return db.habits.filter((h) => h.active && h.days.includes(dow(date)) && (!h.startDate || date >= h.startDate));
}

export function habitDone(db: DB, habitId: string, date: string): boolean {
  return db.habitLogs.some((l) => l.habitId === habitId && l.date === date && l.done);
}

export function doneTasksIn(db: DB, from: string, to: string): Task[] {
  return db.tasks.filter((t) => t.status === "done" && t.completedAt && inRange(dateOf(t.completedAt), from, to));
}

export function sessionsIn(db: DB, from: string, to: string) {
  return db.sessions.filter((s) => inRange(dateOf(s.start), from, to));
}

export function focusMinutes(db: DB, from: string, to: string, area?: Area): number {
  return sessionsIn(db, from, to)
    .filter((s) => !area || s.area === area)
    .reduce((sum, s) => sum + s.actualMin, 0);
}

export const SUBMITTED: Application["status"][] = ["applied", "screening", "interview", "offer", "rejected"];

export function appsSubmittedIn(db: DB, from: string, to: string): Application[] {
  return db.applications.filter((a) => a.appliedDate && SUBMITTED.includes(a.status) && inRange(a.appliedDate, from, to));
}

export function activityMinutes(db: DB, from: string, to: string) {
  const byCategory: Record<string, number> = {};
  const byDomain: Record<string, { minutes: number; category: string }> = {};
  for (const a of db.activity) {
    if (!inRange(dateOf(a.start), from, to)) continue;
    const m = a.seconds / 60;
    byCategory[a.category] = (byCategory[a.category] ?? 0) + m;
    byDomain[a.domain] = { minutes: (byDomain[a.domain]?.minutes ?? 0) + m, category: a.category };
  }
  return { byCategory, byDomain };
}

export function upcomingInterviews(db: DB, fromIso: string, hours: number) {
  const from = Date.parse(fromIso);
  const to = from + hours * 3600_000;
  const out: { title: string; at: string; company?: string; appId?: string }[] = [];
  for (const a of db.applications) {
    if (a.interviewAt && !["rejected", "withdrawn", "offer"].includes(a.status)) {
      const t = Date.parse(a.interviewAt);
      if (t >= from - 3600_000 && t <= to) out.push({ title: `${a.role} interview · ${a.company}`, at: a.interviewAt, company: a.company, appId: a.id });
    }
  }
  for (const e of db.events) {
    const t = Date.parse(e.start);
    if (/interview/i.test(e.title) && t >= from - 3600_000 && t <= to && !out.some((o) => Math.abs(Date.parse(o.at) - t) < 3600_000)) {
      out.push({ title: e.title, at: e.start });
    }
  }
  return out.sort((a, b) => a.at.localeCompare(b.at));
}

/* ---------- goals ---------- */

export function childGoals(db: DB, id: string) {
  return db.goals.filter((g) => g.parentId === id);
}

export function goalFamily(db: DB, id: string): Set<string> {
  const ids = new Set([id]);
  const walk = (pid: string) => childGoals(db, pid).forEach((c) => (ids.add(c.id), walk(c.id)));
  walk(id);
  return ids;
}

export interface GoalProgress {
  pct: number;
  current: number;
  target: number;
  label: string;
}

export function goalProgress(db: DB, goal: Goal, today: string, depth = 0): GoalProgress {
  if (goal.status === "done") return { pct: 100, current: 1, target: 1, label: "Done" };
  const [from, to] = goal.level === "monthly" ? monthRange(today) : yearRange(today);
  const family = goalFamily(db, goal.id);

  if (goal.metric) {
    const { source, target, unit } = goal.metric;
    let current = 0;
    if (source === "manual") current = goal.metric.current ?? 0;
    if (source === "tasks") current = doneTasksIn(db, from, to).filter((t) => t.goalId && family.has(t.goalId)).length;
    if (source === "applications") current = appsSubmittedIn(db, from, to).length;
    if (source === "focusMinutes")
      current = sessionsIn(db, from, to)
        .filter((s) => (s.goalId && family.has(s.goalId)) || goal.level !== "monthly" || s.area === goal.area)
        .reduce((sum, s) => sum + s.actualMin, 0);
    if (source === "courseOutputs")
      current = db.courses.flatMap((c) => c.outputs).filter((o) => inRange(o.date, from, to)).length;
    return { pct: clamp(pct(current, target)), current, target, label: `${Math.round(current)} / ${target} ${unit}` };
  }

  const children = childGoals(db, goal.id).filter((c) => c.status !== "paused");
  if (children.length && depth < 5) {
    const avg = children.reduce((s, c) => s + goalProgress(db, c, today, depth + 1).pct, 0) / children.length;
    return { pct: clamp(avg), current: avg, target: 100, label: `${children.length} sub-goals` };
  }
  const linked = db.tasks.filter((t) => t.goalId === goal.id);
  const done = linked.filter((t) => t.status === "done").length;
  return { pct: clamp(pct(done, linked.length)), current: done, target: linked.length, label: `${done} / ${linked.length} actions` };
}

/** Expected progress for a goal's current period, used to flag "behind". */
export function expectedPct(goal: Goal, today: string): number {
  const [periodStart, to] = goal.level === "monthly" ? monthRange(today) : yearRange(today);
  const created = goal.createdAt.slice(0, 10);
  const from = created > periodStart && created <= to ? created : periodStart;
  const total = (parseDate(to).getTime() - parseDate(from).getTime()) / 86_400_000 + 1;
  const elapsed = (parseDate(today).getTime() - parseDate(from).getTime()) / 86_400_000 + 1;
  return clamp((elapsed / total) * 100);
}

function lastGoalActivity(db: DB, goalId: string): string | undefined {
  const family = goalFamily(db, goalId);
  const dates: string[] = [];
  db.tasks.forEach((t) => t.goalId && family.has(t.goalId) && t.completedAt && dates.push(dateOf(t.completedAt)));
  db.sessions.forEach((s) => s.goalId && family.has(s.goalId) && dates.push(dateOf(s.start)));
  const habitIds = new Set(db.habits.filter((h) => h.goalId && family.has(h.goalId)).map((h) => h.id));
  db.habitLogs.forEach((l) => l.done && habitIds.has(l.habitId) && dates.push(l.date));
  const goal = db.goals.find((g) => g.id === goalId);
  if (goal?.metric?.source === "applications") db.applications.forEach((a) => a.appliedDate && dates.push(a.appliedDate));
  if (goal?.metric?.source === "courseOutputs") db.courses.forEach((c) => c.outputs.forEach((o) => dates.push(o.date)));
  return dates.sort().pop();
}

/* ---------- today ---------- */

export interface AgendaItem {
  id: string;
  kind: "event" | "task" | "habit";
  title: string;
  time?: string;
  slot: number;
  area?: Area;
  done: boolean;
  refId: string;
}

const SLOT: Record<string, number> = { morning: 9, afternoon: 14, evening: 19 };

export function agenda(db: DB, date: string): AgendaItem[] {
  const items: AgendaItem[] = [];
  for (const e of db.events) {
    if (dateOf(e.start) !== date && !(e.allDay && e.start.slice(0, 10) === date)) continue;
    const d = new Date(e.start);
    items.push({ id: `e-${e.id}`, kind: "event", title: e.title, time: e.allDay ? undefined : e.start, slot: e.allDay ? 0 : d.getHours() + d.getMinutes() / 60, area: e.area, done: false, refId: e.id });
  }
  for (const t of db.tasks) {
    if (t.date === date || (!t.date && t.dueDate === date)) {
      items.push({ id: `t-${t.id}`, kind: "task", title: t.title, slot: 12, area: t.area, done: t.status === "done", refId: t.id });
    }
  }
  for (const h of habitsDueOn(db, date)) {
    items.push({ id: `h-${h.id}`, kind: "habit", title: h.title, slot: SLOT[h.timeOfDay ?? ""] ?? 20, area: h.area, done: habitDone(db, h.id, date), refId: h.id });
  }
  return items.sort((a, b) => a.slot - b.slot);
}

export interface Priority {
  key: string;
  title: string;
  reason: string;
  area: Area;
  taskId?: string;
  suggested: boolean;
  score: number;
}

export function topPriorities(db: DB, today: string, nowIso = new Date().toISOString()): Priority[] {
  const interviews = upcomingInterviews(db, nowIso, 48);
  const interviewSoon = interviews.length > 0;
  const activeGoals = new Set(db.goals.filter((g) => g.status === "active").map((g) => g.id));
  const out: Priority[] = [];

  for (const t of db.tasks.filter(isOpen)) {
    const relevant = (t.date && t.date <= today) || (t.dueDate && t.dueDate <= addDays(today, 2)) || (!t.date && t.priority === 1);
    if (!relevant) continue;
    let score = (4 - t.priority) * 10;
    const reasons: string[] = [];
    if ((t.date && t.date < today) || (t.dueDate && t.dueDate < today)) {
      score += 15;
      reasons.push("overdue");
    } else if (t.dueDate && t.dueDate <= addDays(today, 2)) {
      score += 10;
      reasons.push(`due ${t.dueDate === today ? "today" : "soon"}`);
    }
    if (t.goalId && activeGoals.has(t.goalId)) {
      score += 8;
      reasons.push(`moves "${db.goals.find((g) => g.id === t.goalId)?.title}"`);
    }
    if (t.kind === "output") score += 6;
    if (t.kind === "consume") score -= 4;
    if (interviewSoon && /interview|prep|research|practice|mock/i.test(t.title)) {
      score += 40;
      reasons.unshift("interview within 48h");
    } else if (interviewSoon && t.kind === "consume" && t.area === "learning") {
      score -= 10;
      reasons.push("can wait until after your interview");
    }
    if (t.status === "partial") {
      score += 3;
      reasons.push("already started");
    }
    out.push({ key: t.id, title: t.title, reason: reasons.join(" · ") || "planned for today", area: t.area, taskId: t.id, suggested: false, score });
  }

  for (const iv of interviews) {
    const covered = db.tasks.some((t) => isOpen(t) && /interview|prep/i.test(t.title) && (!iv.company || t.title.toLowerCase().includes(iv.company.toLowerCase())));
    if (!covered) {
      const when = dateOf(iv.at) === today ? "today" : dateOf(iv.at) === addDays(today, 1) ? "tomorrow" : DAY_NAMES[dow(dateOf(iv.at))];
      out.push({ key: `iv-${iv.at}`, title: `Prepare for ${iv.company ?? "your"} interview`, reason: `Interview ${when} — more urgent than new learning`, area: "career", suggested: true, score: 90 });
    }
  }

  const weekStart = startOfWeek(today);
  const appsThisWeek = appsSubmittedIn(db, weekStart, today).length;
  const daysIn = Math.min(5, ((dow(today) + 6) % 7) + 1);
  const expected = Math.round((db.settings.weeklyApplicationsTarget / 5) * daysIn);
  const hasCareerTask = out.some((p) => p.area === "career" && !p.suggested);
  if (!hasCareerTask && appsThisWeek < expected && dow(today) !== 0) {
    out.push({
      key: "apps-behind",
      title: `Submit ${Math.max(1, Math.min(3, expected - appsThisWeek))} quality applications`,
      reason: `${appsThisWeek} of ${db.settings.weeklyApplicationsTarget} this week — job search is your top annual goal`,
      area: "career",
      suggested: true,
      score: 45,
    });
  }

  return out.sort((a, b) => b.score - a.score).slice(0, 3);
}

export interface Notice {
  id: string;
  level: "urgent" | "soon" | "info";
  title: string;
  detail?: string;
  href: string;
}

export function notifications(db: DB, today: string, now = new Date()): Notice[] {
  const nowIso = now.toISOString();
  const out: Notice[] = [];

  for (const iv of upcomingInterviews(db, nowIso, 72)) {
    const hrs = (Date.parse(iv.at) - now.getTime()) / 3600_000;
    out.push({ id: `iv-${iv.at}`, level: hrs < 24 ? "urgent" : "soon", title: iv.title, detail: new Date(iv.at).toLocaleString([], { weekday: "short", hour: "2-digit", minute: "2-digit" }), href: "/career" });
  }

  for (const e of db.events) {
    const t = Date.parse(e.start) - now.getTime();
    if (!/interview/i.test(e.title) && t > 0 && t < 3 * 3600_000) {
      out.push({ id: `ev-${e.id}`, level: "soon", title: e.title, detail: `in ${fmtMin(t / 60_000)}`, href: "/" });
    }
  }

  const overdue = db.tasks.filter((t) => isOpen(t) && ((t.dueDate && t.dueDate < today) || (t.date && t.date < today)));
  if (overdue.length) out.push({ id: "overdue", level: "urgent", title: `${plural(overdue.length, "overdue task")}`, detail: overdue.slice(0, 3).map((t) => t.title).join(", "), href: "/plan" });

  for (const t of db.tasks) {
    if (!t.remindAt || t.status === "done" || Date.parse(t.remindAt) > now.getTime() || dateOf(t.remindAt) < addDays(today, -1)) continue;
    out.push({ id: `rem-${t.id}`, level: "soon", title: `Reminder: ${t.url ? t.title : splitUrl(t.title).title}`, detail: t.date ? `planned for ${t.date === today ? "today" : fmtDate(t.date)}` : undefined, href: "/plan" });
  }
  for (const a of db.applications) {
    if (!a.remindAt || a.status !== "saved" || Date.parse(a.remindAt) > now.getTime()) continue;
    out.push({ id: `rem-${a.id}`, level: "soon", title: `Apply: ${a.role || "saved job"}${a.company ? ` · ${a.company}` : ""}`, detail: a.applyBy ? `apply by ${fmtDate(a.applyBy)}` : "saved to apply later", href: "/career" });
  }

  const dueSoon = db.tasks.filter((t) => isOpen(t) && t.dueDate && t.dueDate >= today && t.dueDate <= addDays(today, 1));
  for (const t of dueSoon) out.push({ id: `due-${t.id}`, level: "soon", title: `Deadline: ${t.title}`, detail: t.dueDate === today ? "today" : "tomorrow", href: "/plan" });

  for (const a of db.applications) {
    if (!["applied", "screening"].includes(a.status)) continue;
    const lastChange = a.history[a.history.length - 1]?.at.slice(0, 10) ?? a.appliedDate ?? a.createdAt.slice(0, 10);
    const followDate = a.nextFollowUp ?? addDays(lastChange, db.settings.followUpDays);
    if (followDate <= today) out.push({ id: `fu-${a.id}`, level: "soon", title: `Follow up: ${a.role} · ${a.company}`, detail: `no update since ${lastChange}`, href: "/career" });
  }

  const staleSaved = db.applications.filter((a) => a.status === "saved" && a.createdAt.slice(0, 10) <= addDays(today, -3));
  if (staleSaved.length) out.push({ id: "saved", level: "info", title: `${plural(staleSaved.length, "saved job")} not applied yet`, detail: "Apply or archive them", href: "/career" });

  const weekStart = startOfWeek(today);
  if (dow(today) === 0 && !db.reviews.some((r) => r.kind === "weekly" && r.date >= weekStart)) {
    out.push({ id: "weekly", level: "soon", title: "Sunday weekly review", detail: "10 minutes to set next week's direction", href: "/review" });
  }
  if (now.getHours() >= 19 && !db.reviews.some((r) => r.kind === "daily" && r.date === today)) {
    out.push({ id: "daily", level: "info", title: "Close the day", detail: "Your daily assessment is ready", href: "/review" });
  }

  const order = { urgent: 0, soon: 1, info: 2 };
  return out.sort((a, b) => order[a.level] - order[b.level]);
}

/* ---------- patterns ---------- */

export interface Insight {
  id: string;
  kind: "warning" | "positive" | "tip";
  title: string;
  detail: string;
}

function partOfDay(iso: string) {
  const h = new Date(iso).getHours();
  return h < 12 ? "morning" : h < 17 ? "afternoon" : "evening";
}

export function patterns(db: DB, today: string): Insight[] {
  const out: Insight[] = [];
  const w0 = addDays(today, -6);
  const m0 = addDays(today, -29);
  const act = activityMinutes(db, w0, today);

  const careerBrowse = act.byCategory.career ?? 0;
  const applied7 = appsSubmittedIn(db, w0, today).length;
  if (careerBrowse >= 120 && applied7 < careerBrowse / 60) {
    out.push({ id: "research-vs-apply", kind: "warning", title: "More researching than applying", detail: `You spent ${fmtMin(careerBrowse)} on job sites this week but submitted ${plural(applied7, "application")}. Try a timeboxed session: 25 minutes to shortlist, then apply.` });
  }

  const noOutput = db.courses.filter((c) => c.status !== "planned" && c.progress >= 30 && c.outputs.length === 0 && c.practiceMinutes < c.minutes * 0.2);
  if (noOutput.length) {
    out.push({ id: "consume-vs-build", kind: "warning", title: "Learning without applying", detail: `${noOutput.map((c) => `"${c.title}"`).slice(0, 3).join(", ")} ${noOutput.length === 1 ? "has" : "have"} progress but no practical output yet. Build one small thing before the next lesson.` });
  }

  const active = db.courses.filter((c) => c.status === "active" && c.progress < 100);
  if (active.length >= 3) {
    out.push({ id: "too-many-courses", kind: "tip", title: `${active.length} courses in progress`, detail: "Starting courses is easier than finishing them. Pause all but the one closest to your career goal." });
  }

  const recent = db.sessions.filter((s) => dateOf(s.start) >= m0);
  if (recent.length >= 5) {
    const parts: Record<string, { n: number; good: number; min: number }> = {};
    for (const s of recent) {
      const p = (parts[partOfDay(s.start)] ??= { n: 0, good: 0, min: 0 });
      p.n++;
      p.min += s.actualMin;
      if (s.outcome === "completed") p.good++;
    }
    const best = Object.entries(parts)
      .filter(([, v]) => v.n >= 2)
      .sort((a, b) => b[1].good / b[1].n - a[1].good / a[1].n || b[1].min - a[1].min)[0];
    if (best) out.push({ id: "best-focus", kind: "positive", title: `Your best focus happens in the ${best[0]}`, detail: `${pct(best[1].good, best[1].n)}% of ${best[0]} sessions end completed. Protect that window for your hardest work.` });

    const overruns = recent.filter((s) => s.plannedMin > 0 && s.outcome !== "completed" && s.actualMin >= s.plannedMin * 0.95).length;
    if (overruns >= 3 && overruns / recent.length > 0.4) {
      out.push({ id: "underestimate", kind: "tip", title: "Tasks take longer than planned", detail: `${pct(overruns, recent.length)}% of sessions used the full time without finishing. Plan with a 1.5× buffer or split tasks smaller.` });
    }
  }

  const estimated = db.tasks.filter((t) => t.estimateMin && t.status === "done");
  const ratios = estimated
    .map((t) => db.sessions.filter((s) => s.taskId === t.id).reduce((s, x) => s + x.actualMin, 0) / (t.estimateMin ?? 1))
    .filter((r) => r > 0);
  if (ratios.length >= 3) {
    const avg = ratios.reduce((a, b) => a + b, 0) / ratios.length;
    if (avg > 1.25) out.push({ id: "estimate-ratio", kind: "tip", title: `Tasks take ~${avg.toFixed(1)}× your estimate`, detail: "Your plans assume less time than the work needs. Add buffer when planning tomorrow." });
  }

  const done7 = doneTasksIn(db, w0, today);
  if (done7.length >= 5) {
    const unaligned = done7.filter((t) => !t.goalId || t.kind === "admin").length;
    if (unaligned / done7.length > 0.5) {
      out.push({ id: "busy-not-moving", kind: "warning", title: "Busy, but not moving toward goals", detail: `${pct(unaligned, done7.length)}% of this week's completed tasks were admin or not linked to a goal. Pick one goal-linked output for tomorrow morning.` });
    }
  }

  const neglected = db.goals
    .filter((g) => g.status === "active" && g.level !== "vision" && g.createdAt.slice(0, 10) <= addDays(today, -7))
    .map((g) => ({ g, last: lastGoalActivity(db, g.id) }))
    .filter(({ last }) => !last || last < addDays(today, -14))
    .sort((a, b) => (a.g.level === b.g.level ? 0 : a.g.level === "monthly" ? -1 : 1));
  for (const { g, last } of neglected.slice(0, 2)) {
    out.push({ id: `neglect-${g.id}`, kind: "warning", title: `Neglected: ${g.title}`, detail: last ? `No progress since ${last}.` : "No activity recorded yet. Schedule one small action this week." });
  }
  if (neglected.length > 2) {
    out.push({ id: "neglect-more", kind: "tip", title: `${neglected.length - 2} more goals without recent progress`, detail: neglected.slice(2).map(({ g }) => g.title).join(", ") + ". Pause the ones that aren't a priority this month." });
  }

  for (const t of db.tasks.filter((x) => isOpen(x) && x.deferrals >= 3).slice(0, 3)) {
    out.push({ id: `defer-${t.id}`, kind: "tip", title: `"${t.title}" keeps moving`, detail: `It has been postponed ${t.deferrals} times. That usually means it's unclear or too big — define a 25-minute first step, or decide to drop it.` });
  }

  const days14 = lastNDays(14, today);
  const slipping: { h: Habit; rate: number }[] = [];
  for (const h of db.habits.filter((x) => x.active)) {
    const due = days14.filter((d) => h.days.includes(dow(d)) && d < today && (!h.startDate || d >= h.startDate));
    if (due.length < 4) continue;
    const rate = due.filter((d) => habitDone(db, h.id, d)).length / due.length;
    if (rate < 0.4) slipping.push({ h, rate });
    else if (rate >= 0.85) out.push({ id: `habit-${h.id}`, kind: "positive", title: `${h.title} is consistent`, detail: `${Math.round(rate * 100)}% over two weeks. Keep it.` });
  }
  if (slipping.length === 1) {
    const { h, rate } = slipping[0];
    out.push({ id: `habit-${h.id}`, kind: "warning", title: `${h.title} is slipping`, detail: `Done ${Math.round(rate * 100)}% of scheduled days in the last two weeks. Consider a smaller version or a better time slot.` });
  } else if (slipping.length > 1) {
    out.push({ id: "habits-slipping", kind: "warning", title: `${slipping.length} routines are slipping`, detail: `${slipping.map(({ h, rate }) => `${h.title} (${Math.round(rate * 100)}%)`).join(", ")}. Too many routines at once? Keep the two that matter most and shrink the rest.` });
  }

  const distraction = act.byCategory.distraction ?? 0;
  if (distraction >= 300) {
    const top = Object.entries(act.byDomain)
      .filter(([, v]) => v.category === "distraction")
      .sort((a, b) => b[1].minutes - a[1].minutes)
      .slice(0, 3)
      .map(([d, v]) => `${d} (${fmtMin(v.minutes)})`);
    out.push({ id: "distraction", kind: "warning", title: `${fmtMin(distraction)} on distracting sites this week`, detail: `Mostly ${top.join(", ")}. That's time you could protect for applications or building.` });
  }

  const workMin = focusMinutes(db, w0, today, "career") + focusMinutes(db, w0, today, "learning");
  const peopleHabits = new Set(db.habits.filter((h) => h.area === "relationships").map((h) => h.id));
  const peopleDone = db.habitLogs.some((l) => l.done && peopleHabits.has(l.habitId) && l.date >= addDays(today, -13));
  const peopleLogged = db.lifeLogs.some((l) => l.area === "relationships" && l.date >= addDays(today, -13));
  if (workMin >= 600 && !peopleDone && !peopleLogged) {
    out.push({ id: "balance", kind: "warning", title: "Work is crowding out people", detail: `${fmtMin(workMin)} of career and learning focus this week, and no time with friends or family logged in two weeks.` });
  }

  for (const d of [today, addDays(today, 1)]) {
    const load =
      db.tasks.filter((t) => isOpen(t) && t.date === d).reduce((s, t) => s + (t.estimateMin ?? 30), 0) +
      habitsDueOn(db, d).reduce((s, h) => s + (h.targetMin ?? 15), 0) +
      db.events.filter((e) => dateOf(e.start) === d && e.end).reduce((s, e) => s + (Date.parse(e.end!) - Date.parse(e.start)) / 60_000, 0);
    if (load > 600) out.push({ id: `overload-${d}`, kind: "warning", title: `${d === today ? "Today" : "Tomorrow"} is overloaded`, detail: `About ${fmtMin(load)} of commitments. Move or drop the lowest-value task.` });
  }

  return out;
}

/* ---------- daily assessment ---------- */

export interface Assessment {
  date: string;
  stats: {
    tasksDone: number;
    tasksPlanned: number;
    habitsDone: number;
    habitsDue: number;
    focusMin: number;
    focusTarget: number;
    appsSubmitted: number;
    appsTarget: number;
    learningMin: number;
    distractionMin: number;
  };
  wentWell: string[];
  attention: string[];
  tomorrow: string[];
}

export function dailyAssessment(db: DB, date: string): Assessment {
  const planned = db.tasks.filter((t) => t.date === date);
  const done = planned.filter((t) => t.status === "done");
  const extraDone = doneTasksIn(db, date, date).filter((t) => t.date !== date);
  const due = habitsDueOn(db, date);
  const habitsDone = due.filter((h) => habitDone(db, h.id, date));
  const missed = due.filter((h) => !habitDone(db, h.id, date));
  const focusMin = focusMinutes(db, date, date);
  const learningMin = focusMinutes(db, date, date, "learning");
  const apps = appsSubmittedIn(db, date, date).length;
  const isWeekday = dow(date) >= 1 && dow(date) <= 5;
  const appsTarget = isWeekday ? Math.ceil(db.settings.weeklyApplicationsTarget / 5) : 0;
  const distractionMin = activityMinutes(db, date, date).byCategory.distraction ?? 0;
  const learningTarget = due.filter((h) => h.area === "learning").reduce((s, h) => s + (h.targetMin ?? 0), 0) || 60;
  const tomorrow = addDays(date, 1);

  const wentWell: string[] = [];
  const attention: string[] = [];
  const next: string[] = [];

  if (appsTarget && apps >= appsTarget) wentWell.push(`You hit your career target: ${plural(apps, "application")} submitted.`);
  else if (apps > 0) wentWell.push(`${plural(apps, "application")} submitted.`);
  if (learningMin >= learningTarget) wentWell.push(`You ${learningMin > learningTarget ? "exceeded" : "met"} your learning target (${fmtMin(learningMin)}).`);
  if (focusMin >= db.settings.dailyFocusTargetMin) wentWell.push(`${fmtMin(focusMin)} of focused work — above your daily target.`);
  const spiritual = due.filter((h) => h.area === "spiritual");
  if (spiritual.length && spiritual.every((h) => habitDone(db, h.id, date))) wentWell.push("Your spiritual routine was maintained.");
  const outputs = [...done, ...extraDone].filter((t) => t.kind === "output").slice(0, 2);
  outputs.forEach((t) => wentWell.push(`Completed: ${t.title}.`));

  for (const h of missed) attention.push(`${h.title} was missed.`);
  const unfinished = planned.filter(isOpen);
  const blocked = planned.filter((t) => t.status === "blocked");
  if (unfinished.length) attention.push(`${plural(unfinished.length, "planned task")} unfinished.`);
  if (blocked.length) attention.push(`Blocked: ${blocked.map((t) => t.title).join(", ")}.`);
  if (appsTarget && apps < appsTarget) attention.push(`Applications: ${apps} of ${appsTarget}.`);
  if (focusMin < db.settings.dailyFocusTargetMin / 2 && isWeekday) attention.push(`Only ${fmtMin(focusMin)} of focused work recorded.`);
  if (distractionMin >= 60) attention.push(`${fmtMin(distractionMin)} on distracting sites.`);
  const load = planned.reduce((s, t) => s + (t.estimateMin ?? 30), 0) + due.reduce((s, h) => s + (h.targetMin ?? 15), 0);
  const overloaded = load > 540 || (unfinished.length >= 3 && missed.length >= 1);
  if (overloaded) attention.push("Your schedule was overloaded.");

  const interviews = upcomingInterviews(db, `${tomorrow}T00:00:00`, 24);
  interviews.forEach((iv) => next.push(`Prioritise preparation for ${iv.title}.`));
  const dueTomorrow = new Set(habitsDueOn(db, tomorrow).map((h) => h.id));
  for (const h of missed.filter((x) => x.area === "health" || x.area === "relationships")) {
    next.push(dueTomorrow.has(h.id) ? `Protect tomorrow's ${h.title.toLowerCase()} slot — schedule it before work runs over.` : `Move ${h.title.toLowerCase()} to an earlier available evening slot tomorrow.`);
  }
  if (appsTarget && apps >= appsTarget) next.push("Keep the same job-search target.");
  else if (appsTarget) next.push("Start tomorrow with applications, before research or learning.");
  if (overloaded || learningMin > learningTarget * 1.2) next.push("Avoid adding another learning commitment.");
  if (unfinished.length) next.push(`Carry over or drop: ${unfinished.slice(0, 3).map((t) => t.title).join(", ")}.`);
  if (!next.length) next.push("Keep the same plan — it's working.");

  return {
    date,
    stats: {
      tasksDone: done.length + extraDone.length,
      tasksPlanned: planned.length,
      habitsDone: habitsDone.length,
      habitsDue: due.length,
      focusMin,
      focusTarget: db.settings.dailyFocusTargetMin,
      appsSubmitted: apps,
      appsTarget,
      learningMin,
      distractionMin,
    },
    wentWell,
    attention,
    tomorrow: next,
  };
}

/* ---------- five dimensions ---------- */

export const DIMENSIONS = ["consistency", "execution", "growth", "wellbeing", "fulfilment"] as const;
export type Dimension = (typeof DIMENSIONS)[number];
export type DimensionScores = Record<Dimension, number | null>;

export function habitRate(db: DB, from: string, to: string, areas?: Area[]): number | null {
  let due = 0;
  let done = 0;
  const today = todayStr();
  for (let d = from; d <= to; d = addDays(d, 1)) {
    for (const h of habitsDueOn(db, d)) {
      if (areas && !areas.includes(h.area)) continue;
      const isDone = habitDone(db, h.id, d);
      if (d === today && !isDone) continue;
      due++;
      if (isDone) done++;
    }
  }
  return due ? done / due : null;
}

export function dimensionScores(db: DB, from: string, to: string): DimensionScores {
  const days = Math.max(1, (parseDate(to).getTime() - parseDate(from).getTime()) / 86_400_000 + 1);
  const consistency = habitRate(db, from, to);

  const planned = db.tasks.filter((t) => t.date && inRange(t.date, from, to) && t.kind !== "consume");
  const taskRate = planned.length ? planned.filter((t) => t.status === "done").length / planned.length : null;
  const focusRate = Math.min(1, focusMinutes(db, from, to) / (db.settings.dailyFocusTargetMin * Math.min(days, 5)));
  const execution = taskRate === null && focusRate === 0 ? null : taskRate === null ? focusRate : (taskRate + focusRate) / 2;

  const learnMin = focusMinutes(db, from, to, "learning");
  const outputs = db.courses.flatMap((c) => c.outputs).filter((o) => inRange(o.date, from, to)).length;
  const buildTasks = doneTasksIn(db, from, to).filter((t) => t.area === "learning" && t.kind === "output").length;
  const growth = learnMin || outputs || buildTasks ? Math.min(1, (learnMin / 300) * 0.5 + outputs * 0.3 + buildTasks * 0.08) : null;

  const health = habitRate(db, from, to, ["health"]);
  const sleep = db.lifeLogs.filter((l) => l.type === "Sleep" && l.value && inRange(l.date, from, to));
  const sleepScore = sleep.length ? sleep.reduce((s, l) => s + Math.min(1, (l.value ?? 0) / 7.5), 0) / sleep.length : null;
  const wellParts = [health, sleepScore].filter((x): x is number => x !== null);
  const wellbeing = wellParts.length ? wellParts.reduce((a, b) => a + b, 0) / wellParts.length : null;

  const soulRate = habitRate(db, from, to, ["spiritual", "relationships"]);
  const soulLogs = db.lifeLogs.filter((l) => (l.area === "relationships" || l.area === "spiritual") && inRange(l.date, from, to)).length;
  const fulfilment = soulRate === null && !soulLogs ? null : Math.min(1, (soulRate ?? 0) * 0.75 + Math.min(0.25, soulLogs * 0.08));

  const toScore = (x: number | null) => (x === null ? null : clamp(x * 100));
  return {
    consistency: toScore(consistency),
    execution: toScore(execution),
    growth: toScore(growth),
    wellbeing: toScore(wellbeing),
    fulfilment: toScore(fulfilment),
  };
}

export function weeklyTrend(db: DB, today: string, weeks = 6) {
  const thisWeek = startOfWeek(today);
  return Array.from({ length: weeks }, (_, i) => {
    const from = addDays(thisWeek, -7 * (weeks - 1 - i));
    const to = i === weeks - 1 ? today : addDays(from, 6);
    return { week: from, scores: dimensionScores(db, from, to) };
  });
}

/* ---------- weekly review ---------- */

export function careerFunnel(db: DB) {
  const counts: Record<string, number> = {};
  for (const a of db.applications) counts[a.status] = (counts[a.status] ?? 0) + 1;
  const submitted = db.applications.filter((a) => SUBMITTED.includes(a.status) || a.status === "withdrawn").length;
  const responded = db.applications.filter((a) => ["screening", "interview", "offer", "rejected"].includes(a.status)).length;
  const interviews = db.applications.filter((a) => ["interview", "offer"].includes(a.status) || a.history.some((h) => h.status === "interview")).length;
  const offers = counts.offer ?? 0;
  const byResume: Record<string, { sent: number; responses: number }> = {};
  for (const a of db.applications.filter((x) => x.appliedDate)) {
    const k = a.resumeVersion || "unspecified";
    byResume[k] ??= { sent: 0, responses: 0 };
    byResume[k].sent++;
    if (["screening", "interview", "offer"].includes(a.status) || a.history.some((h) => h.status === "interview")) byResume[k].responses++;
  }
  let leak = "";
  if (submitted >= 8 && responded / submitted < 0.1) leak = "Very few responses: applications aren't converting. Tailor your resume and target roles that match your profile more closely.";
  else if (interviews >= 3 && offers === 0) leak = "You're getting interviews but not offers — interview practice is the highest-leverage fix.";
  else if (submitted < 5) leak = "Volume is the bottleneck. Aim for a steady daily cadence of quality applications.";
  return { counts, submitted, responded, interviews, offers, responseRate: pct(responded, submitted), byResume, leak };
}

export function weeklyReview(db: DB, today: string) {
  const from = startOfWeek(today);
  const to = addDays(from, 6) > today ? today : addDays(from, 6);
  const sessions = sessionsIn(db, from, to);
  const byArea: Record<string, number> = {};
  sessions.forEach((s) => (byArea[s.area] = (byArea[s.area] ?? 0) + s.actualMin));
  const done = doneTasksIn(db, from, to);
  const goalsBehind = db.goals
    .filter((g) => g.status === "active" && g.level === "monthly")
    .map((g) => ({ goal: g, p: goalProgress(db, g, today), expected: expectedPct(g, today) }))
    .filter((x) => x.p.pct + 10 < x.expected);
  const nextPriorities = [
    ...goalsBehind.slice(0, 2).map((x) => `Catch up on "${x.goal.title}" (${x.p.label}, expected ~${x.expected}%).`),
    ...patterns(db, today)
      .filter((p) => p.kind === "warning")
      .slice(0, 3)
      .map((p) => p.title),
  ];
  return {
    from,
    to,
    focusMin: sessions.reduce((s, x) => s + x.actualMin, 0),
    byArea,
    tasksDone: done.length,
    outputTasks: done.filter((t) => t.kind === "output").length,
    consumeTasks: done.filter((t) => t.kind === "consume").length,
    apps: appsSubmittedIn(db, from, to).length,
    outputs: db.courses.flatMap((c) => c.outputs.filter((o) => inRange(o.date, from, to)).map((o) => `${o.title} (${c.title})`)),
    habitRate: habitRate(db, from, to),
    funnel: careerFunnel(db),
    goalsBehind,
    nextPriorities,
  };
}
