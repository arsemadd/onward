import { toDateStr } from "./dates";
import type { ActivityCategory, DB, Goal, Habit } from "./types";

export const DEFAULT_DOMAIN_CATEGORIES: Record<string, ActivityCategory> = {
  "linkedin.com": "career",
  "indeed.com": "career",
  "glassdoor.com": "career",
  "wellfound.com": "career",
  "remoteok.com": "career",
  "weworkremotely.com": "career",
  "upwork.com": "career",
  "greenhouse.io": "career",
  "lever.co": "career",
  "workable.com": "career",
  "coursera.org": "learning",
  "udemy.com": "learning",
  "edx.org": "learning",
  "deeplearning.ai": "learning",
  "kaggle.com": "learning",
  "huggingface.co": "learning",
  "github.com": "work",
  "localhost": "work",
  "cursor.com": "work",
  "docs.google.com": "work",
  "notion.so": "work",
  "chatgpt.com": "work",
  "claude.ai": "work",
  "facebook.com": "distraction",
  "instagram.com": "distraction",
  "tiktok.com": "distraction",
  "x.com": "distraction",
  "twitter.com": "distraction",
  "reddit.com": "distraction",
  "netflix.com": "distraction",
  "youtube.com": "neutral",
};

export function emptyDB(): DB {
  return {
    goals: [],
    tasks: [],
    habits: [],
    habitLogs: [],
    sessions: [],
    applications: [],
    courses: [],
    lifeLogs: [],
    events: [],
    reviews: [],
    activity: [],
    notes: [],
    interviewPreps: [],
    workProjects: [],
    timeEntries: [],
    workInvoices: [],
    settings: {
      name: "",
      dailyFocusTargetMin: 180,
      weeklyApplicationsTarget: 10,
      followUpDays: 7,
      storePageTitles: true,
      domainCategories: { ...DEFAULT_DOMAIN_CATEGORIES },
    },
  };
}

/** Starter goals and routines. Progress starts at zero. */
export function seedDB(): DB {
  const db = emptyDB();
  const now = new Date().toISOString();
  const g = (id: string, rest: Omit<Goal, "id" | "createdAt" | "status">): Goal => ({
    id,
    createdAt: now,
    status: "active",
    ...rest,
  });

  db.goals = [
    g("vision", { title: "Become financially independent and build a fulfilling life", level: "vision", area: "personal" }),
    g("annual-job", { title: "Secure a good remote job", level: "annual", area: "career", parentId: "vision" }),
    g("annual-skills", { title: "Improve professional skills", level: "annual", area: "learning", parentId: "vision" }),
    g("annual-finance", { title: "Build financial stability", level: "annual", area: "finance", parentId: "vision" }),
    g("annual-life", { title: "Protect faith, health and relationships", level: "annual", area: "health", parentId: "vision" }),
    g("m-apps", {
      title: "Submit quality applications",
      level: "monthly",
      area: "career",
      parentId: "annual-job",
      metric: { target: 30, unit: "applications", source: "applications" },
    }),
    g("m-interview", {
      title: "Improve interview performance",
      level: "monthly",
      area: "career",
      parentId: "annual-job",
      metric: { target: 8, unit: "practice tasks", source: "tasks" },
    }),
    g("m-ai-project", {
      title: "Complete an AI project",
      level: "monthly",
      area: "learning",
      parentId: "annual-skills",
      metric: { target: 1, unit: "portfolio outputs", source: "courseOutputs" },
    }),
    g("m-focus", {
      title: "Do deep, focused work",
      level: "monthly",
      area: "learning",
      parentId: "annual-skills",
      metric: { target: 3000, unit: "focus minutes", source: "focusMinutes" },
    }),
  ];

  const startDate = toDateStr(new Date());
  const h = (id: string, rest: Omit<Habit, "id" | "active">): Habit => ({ id, active: true, startDate, ...rest });
  const everyDay = [0, 1, 2, 3, 4, 5, 6];
  const weekdays = [1, 2, 3, 4, 5];
  db.habits = [
    h("h-bible", { title: "Bible reading", area: "spiritual", days: everyDay, targetMin: 20, timeOfDay: "morning", goalId: "annual-life" }),
    h("h-prayer", { title: "Prayer", area: "spiritual", days: everyDay, targetMin: 10, timeOfDay: "morning", goalId: "annual-life" }),
    h("h-apply", { title: "Apply for two positions", area: "career", days: weekdays, targetMin: 60, timeOfDay: "morning", goalId: "m-apps" }),
    h("h-interview", { title: "Practice an interview", area: "career", days: [2, 4], targetMin: 30, timeOfDay: "afternoon", goalId: "m-interview" }),
    h("h-build", { title: "Build one project feature", area: "learning", days: weekdays, targetMin: 60, timeOfDay: "afternoon", goalId: "m-ai-project" }),
    h("h-gym", { title: "Gym", area: "health", days: [1, 3, 5], targetMin: 60, timeOfDay: "evening", goalId: "annual-life" }),
    h("h-walk", { title: "Walk", area: "health", days: everyDay, targetMin: 30, goalId: "annual-life" }),
    h("h-church", { title: "Church", area: "spiritual", days: [0], timeOfDay: "morning", goalId: "annual-life" }),
    h("h-people", { title: "Time with friends or family", area: "relationships", days: [6], goalId: "annual-life" }),
  ];
  return db;
}
