import { addDays, fmtMin } from "./dates";
import {
  activityMinutes,
  careerFunnel,
  dailyAssessment,
  expectedPct,
  focusMinutes,
  goalProgress,
  isOpen,
  notifications,
  patterns,
  topPriorities,
  weeklyReview,
} from "./engine";
import type { DB } from "./types";

type Intent = "today" | "tomorrow" | "goals" | "career" | "skills" | "time" | "stop" | "balance" | "overview";

const INTENTS: [RegExp, Intent][] = [
  [/tomorrow/i, "tomorrow"],
  [/(balanc|personal life|family|friends|health|burn)/i, "balance"],
  [/(job|application|interview|career|recruit|offer)/i, "career"],
  [/(focus on|today|priorit(y|ies)|what should i do)/i, "today"],
  [/(on track|goal|monthly|progress)/i, "goals"],
  [/(skill|learn|course|study)/i, "skills"],
  [/(stop|quit|drop|waste|distract)/i, "stop"],
  [/(time|productive|hours|week)/i, "time"],
];

export function detectIntent(q: string): Intent {
  return INTENTS.find(([re]) => re.test(q))?.[1] ?? "overview";
}

const bullets = (xs: string[]) => xs.map((x) => `• ${x}`).join("\n");

/** Deterministic answers computed from your own data. Used directly, or as grounding for an LLM. */
export function ruleBasedAnswer(db: DB, today: string, question: string): string {
  const intent = detectIntent(question);
  const ps = patterns(db, today);
  const w0 = addDays(today, -6);

  switch (intent) {
    case "today":
    case "tomorrow": {
      const day = intent === "tomorrow" ? addDays(today, 1) : today;
      const pr = topPriorities(db, day, intent === "tomorrow" ? `${day}T08:00:00` : undefined);
      if (!pr.length) return "Nothing urgent is scheduled. Pick one goal-linked output (an application, a project feature) and do it first.";
      return `The most important ${intent === "tomorrow" ? "things for tomorrow" : "things today"}:\n${bullets(pr.map((p) => `${p.title} — ${p.reason}`))}`;
    }
    case "goals": {
      const monthly = db.goals.filter((g) => g.status === "active" && g.level === "monthly");
      if (!monthly.length) return "You have no active monthly outcomes. Add 2–3 in Goals so I can track whether you're on pace.";
      const lines = monthly.map((g) => {
        const p = goalProgress(db, g, today);
        const exp = expectedPct(g, today);
        const status = p.pct >= exp ? "on track" : p.pct + 15 >= exp ? "slightly behind" : "behind";
        return `${g.title}: ${p.label} (${p.pct}%, expected ~${exp}%) — ${status}`;
      });
      return `Monthly outcomes:\n${bullets(lines)}`;
    }
    case "career": {
      const f = careerFunnel(db);
      const lines = [
        `${f.submitted} submitted · ${f.responded} responses (${f.responseRate}%) · ${f.interviews} interviews · ${f.offers} offers`,
        `${db.applications.filter((a) => a.status === "saved").length} saved jobs waiting to be applied to`,
      ];
      const research = ps.find((p) => p.id === "research-vs-apply");
      if (research) lines.push(research.detail);
      if (f.leak) lines.push(f.leak);
      const best = Object.entries(f.byResume).filter(([, v]) => v.sent >= 3).sort((a, b) => b[1].responses / b[1].sent - a[1].responses / a[1].sent)[0];
      if (best) lines.push(`Best-performing resume: "${best[0]}" (${best[1].responses}/${best[1].sent} responses).`);
      return `Job search:\n${bullets(lines)}`;
    }
    case "skills": {
      const byCat: Record<string, { min: number; outputs: number; skills: Set<string> }> = {};
      for (const c of db.courses) {
        const e = (byCat[c.category] ??= { min: 0, outputs: 0, skills: new Set() });
        e.min += c.minutes + c.practiceMinutes;
        e.outputs += c.outputs.length;
        c.skills.forEach((s) => e.skills.add(s));
      }
      const lines = Object.entries(byCat).map(([k, v]) => `${k}: ${fmtMin(v.min)}, ${v.outputs} portfolio outputs${v.skills.size ? `, skills: ${[...v.skills].slice(0, 4).join(", ")}` : ""}`);
      const gap = Object.entries(byCat).find(([, v]) => v.min > 120 && v.outputs === 0);
      return [
        lines.length ? `Learning so far:\n${bullets(lines)}` : "No courses tracked yet.",
        gap ? `Priority: turn ${gap[0]} into a portfolio piece — you've invested time but have nothing to show employers yet.` : "Priority: the skills named in the roles you're applying for. Build one project that demonstrates them.",
      ].join("\n\n");
    }
    case "time": {
      const total = focusMinutes(db, w0, today);
      const areas = ["career", "learning", "spiritual", "health", "personal"].map((a) => [a, focusMinutes(db, w0, today, a as never)] as const).filter(([, m]) => m > 0);
      const act = activityMinutes(db, w0, today).byCategory;
      return [
        `Focused time in the last 7 days: ${fmtMin(total)}.`,
        areas.length ? bullets(areas.map(([a, m]) => `${a}: ${fmtMin(m)}`)) : "",
        Object.keys(act).length ? `Browser time: ${Object.entries(act).map(([k, v]) => `${k} ${fmtMin(v)}`).join(", ")}.` : "",
      ].filter(Boolean).join("\n");
    }
    case "stop": {
      const cands = ps.filter((p) => ["distraction", "too-many-courses", "research-vs-apply", "busy-not-moving"].includes(p.id) || p.id.startsWith("defer-"));
      return cands.length ? `Consider stopping or reducing:\n${bullets(cands.map((p) => `${p.title}. ${p.detail}`))}` : "Nothing stands out as wasted effort this week. Keep the current shape.";
    }
    case "balance": {
      const work = focusMinutes(db, w0, today, "career") + focusMinutes(db, w0, today, "learning");
      const life = db.lifeLogs.filter((l) => l.date >= w0).length;
      const flags = ps.filter((p) => p.id === "balance" || p.id.startsWith("habit"));
      return [`Last 7 days: ${fmtMin(work)} of career/learning focus and ${life} personal-life entries.`, flags.length ? bullets(flags.map((p) => `${p.title}. ${p.detail}`)) : "Your routines look balanced."].join("\n");
    }
    default: {
      const a = dailyAssessment(db, today);
      const notes = notifications(db, today).slice(0, 3).map((n) => n.title);
      const open = db.tasks.filter(isOpen).length;
      return [
        `Today: ${a.stats.tasksDone}/${a.stats.tasksPlanned} planned tasks, ${a.stats.habitsDone}/${a.stats.habitsDue} routines, ${fmtMin(a.stats.focusMin)} focus. ${open} open tasks overall.`,
        notes.length ? `Needs attention:\n${bullets(notes)}` : "",
        ps.length ? `Patterns:\n${bullets(ps.slice(0, 3).map((p) => p.title))}` : "",
      ].filter(Boolean).join("\n\n");
    }
  }
}

/** Aggregated, minimal context for an external model. No emails, page titles or notes. */
export function aiContext(db: DB, today: string) {
  const a = dailyAssessment(db, today);
  return {
    today,
    goals: db.goals
      .filter((g) => g.status === "active")
      .map((g) => ({ title: g.title, level: g.level, area: g.area, progress: goalProgress(db, g, today).label, expectedPct: g.level === "vision" ? undefined : expectedPct(g, today) })),
    priorities: topPriorities(db, today).map((p) => `${p.title} (${p.reason})`),
    notifications: notifications(db, today).map((n) => n.title),
    patterns: patterns(db, today).map((p) => `${p.title}: ${p.detail}`),
    today_stats: a.stats,
    week: (() => {
      const r = weeklyReview(db, today);
      return { focusMin: r.focusMin, byArea: r.byArea, tasksDone: r.tasksDone, outputTasks: r.outputTasks, apps: r.apps, habitRate: r.habitRate };
    })(),
    career: (() => {
      const f = careerFunnel(db);
      return { counts: f.counts, responseRate: f.responseRate, interviews: f.interviews, offers: f.offers };
    })(),
    openTasks: db.tasks.filter(isOpen).slice(0, 25).map((t) => ({ title: t.title, area: t.area, kind: t.kind, date: t.date, due: t.dueDate, deferrals: t.deferrals })),
  };
}

export const SYSTEM_PROMPT = `You are the assistant inside "Daymark", a single user's personal life operating system.
Your jobs: personal planner, activity analyst, goal evaluator, learning advisor and accountability partner.
Rules:
- Ground every statement in the JSON context provided. If data is missing, say so and suggest what to track.
- Be direct and specific: name tasks, goals and numbers. Prefer 3-6 short bullets.
- Distinguish consuming information from producing outputs (applications, project features, portfolio pieces).
- Point out avoidance patterns kindly, without shaming. Doing less but better is a valid recommendation.
- Respect balance: faith, health and relationships are first-class goals, not leftovers.
- Never invent events, emails or progress.`;
