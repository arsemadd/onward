/* Smoke test for the planning/insight engine: npx tsx scripts/engine-check.ts */
import { ruleBasedAnswer } from "../src/lib/assistant";
import { describeDraft, parseCapture } from "../src/lib/capture";
import { weekCompare } from "../src/lib/compare";
import { parseJobEmail, parseJobTitle } from "../src/lib/classify";
import { addDays, todayStr } from "../src/lib/dates";
import { agenda, dailyAssessment, notifications, patterns, topPriorities, weeklyReview, weeklyTrend } from "../src/lib/engine";
import { parseIcs } from "../src/lib/ics";
import { seedDB } from "../src/lib/seed";

const today = todayStr();
const db = seedDB();
db.goals.forEach((g) => (g.createdAt = `${addDays(today, -20)}T08:00:00.000Z`));
db.habits.forEach((h) => (h.startDate = addDays(today, -20)));
for (let i = 1; i <= 14; i++) {
  const d = addDays(today, -i);
  if (i % 2) db.habitLogs.push({ id: `l${i}`, habitId: "h-bible", date: d, done: true });
  db.sessions.push({ id: `s${i}`, start: `${d}T08:30:00`, end: `${d}T09:20:00`, plannedMin: 50, actualMin: 50, area: i % 3 ? "career" : "learning", label: "Job search", outcome: i % 4 ? "completed" : "partial", distractions: 1, goalId: "m-apps" });
  db.activity.push({ id: `a${i}`, domain: "linkedin.com", start: `${d}T10:00:00`, end: `${d}T11:00:00`, seconds: 3600, category: "career" });
  db.activity.push({ id: `r${i}`, domain: "reddit.com", start: `${d}T21:00:00`, end: `${d}T22:00:00`, seconds: 3600, category: "distraction" });
}
db.tasks.push({ id: "t1", title: "Fix resume", area: "career", kind: "output", date: today, priority: 1, status: "todo", deferrals: 4, createdAt: "" });
db.applications.push({ id: "a1", company: "Acme", role: "PM", status: "applied", appliedDate: addDays(today, -10), history: [{ status: "applied", at: `${addDays(today, -10)}T10:00:00Z` }], createdAt: "", updatedAt: "" });
db.courses.push({ id: "c1", title: "LLM Agents", provider: "x", category: "AI", progress: 60, minutes: 600, practiceMinutes: 0, notes: "", takeaways: "", skills: [], outputs: [], assignmentsDone: 0, assignmentsTotal: 0, status: "active", createdAt: "", updatedAt: "" });

const show = (label: string, v: unknown) => console.log(`\n== ${label}\n`, typeof v === "string" ? v : JSON.stringify(v, null, 1));
show("agenda", agenda(db, today).length);
show("priorities", topPriorities(db, today).map((p) => p.title));
show("notifications", notifications(db, today).map((n) => n.title));
show("patterns", patterns(db, today).map((p) => p.title));
show("daily", dailyAssessment(db, addDays(today, -1)));
show("weekly.nextPriorities", weeklyReview(db, today).nextPriorities);
show("trend", weeklyTrend(db, today).map((w) => w.scores));
for (const q of ["What should I focus on today?", "Am I on track with my monthly goals?", "Why am I not progressing with job applications?", "Which skills should I prioritize?", "How much time did I spend productively this week?", "What should I stop doing?", "Am I balancing my personal life and career?", "What is the most important thing I can do tomorrow?"]) {
  show(q, ruleBasedAnswer(db, today, q));
}
show("emails", [
  parseJobEmail("Thank you for applying to the Senior Product Manager position at Acme Corp. We have received your application."),
  parseJobEmail("Hi Martin, we'd like to schedule an interview for the AI Engineer role at Globex. Please share your availability."),
  parseJobEmail("Unfortunately, we have decided not to move forward with your application to Initech."),
]);
show("titles", [parseJobTitle("(2) Growth Marketer | Hooli | LinkedIn"), parseJobTitle("Data Analyst at Pied Piper"), parseJobTitle("Product Lead - Stark Industries - Indeed.com")]);
show("capture", ["Fix resume tomorrow 30m !", "Apply to Product Manager at Acme", "Interview with Globex fri 10am", "gym 45m", "slept 7h", "prayed this morning", "course: https://www.coursera.org/learn/ai-agents", "https://www.linkedin.com/jobs/view/123", "Call mom sunday"].map((t) => {
  const d = parseCapture(t, today);
  return `${t}  →  ${d.kind} | ${d.kind === "job" ? `${d.role} @ ${d.company}` : d.title} | ${describeDraft(d).join(", ")}`;
}));
const wk = weekCompare(db, today);
show("weekCompare", { days: wk.daysIn, metrics: wk.metrics.map((m) => `${m.label}: ${m.now} vs ${m.prev}`), takeaways: wk.takeaways, balance: wk.balance, tasks: wk.tasks });
show("ics", parseIcs("BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:1\r\nDTSTART:20261117T090000Z\r\nDTEND:20261117T100000Z\r\nSUMMARY:Interview with Acme\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nDTSTART;VALUE=DATE:20261122\r\nSUMMARY:Church\r\nEND:VEVENT\r\nEND:VCALENDAR"));
