/** Builds a fictional Daymark dataset for public marketing screenshots. Never touches data/daymark.json. */
import { writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";

const now = new Date();
const iso = (d = now) => d.toISOString();
const day = (offset = 0) => {
  const d = new Date(now);
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
};
const uid = () => crypto.randomUUID();

const db = {
  goals: [
    { id: "vision", title: "Build a calm, focused career", level: "vision", area: "personal", status: "active", createdAt: iso() },
    { id: "annual-job", title: "Land a strong remote product role", level: "annual", area: "career", parentId: "vision", status: "active", createdAt: iso() },
    { id: "m-apps", title: "Submit quality applications", level: "monthly", area: "career", parentId: "annual-job", status: "active", createdAt: iso(), metric: { target: 30, unit: "applications", source: "applications" } },
  ],
  tasks: [
    { id: uid(), title: "Ship discovery notes for the payments redesign", area: "career", kind: "deep", priority: 1, status: "todo", plannedDate: day(0), estimateMin: 90, deferrals: 0, createdAt: iso(), goalId: "m-apps" },
    { id: uid(), title: "Submit 2 tailored applications", area: "career", kind: "admin", priority: 1, status: "todo", plannedDate: day(0), estimateMin: 60, deferrals: 0, createdAt: iso(), goalId: "m-apps" },
    { id: uid(), title: "Draft interview stories for behavioural round", area: "career", kind: "deep", priority: 2, status: "todo", plannedDate: day(1), estimateMin: 45, deferrals: 0, createdAt: iso() },
  ],
  habits: [
    { id: "h-write", title: "Morning writing", area: "learning", days: [0, 1, 2, 3, 4, 5, 6], targetMin: 20, timeOfDay: "morning", active: true, startDate: day(-30) },
    { id: "h-apply", title: "Apply for two positions", area: "career", days: [1, 2, 3, 4, 5], targetMin: 60, timeOfDay: "morning", active: true, startDate: day(-30), goalId: "m-apps" },
    { id: "h-build", title: "Build one product feature", area: "learning", days: [1, 2, 3, 4, 5], targetMin: 60, timeOfDay: "afternoon", active: true, startDate: day(-30) },
    { id: "h-gym", title: "Gym or walk", area: "health", days: [1, 2, 3, 4, 5, 6], targetMin: 40, timeOfDay: "evening", active: true, startDate: day(-30) },
  ],
  habitLogs: [],
  sessions: [],
  applications: [
    { id: uid(), company: "Northline", role: "Product Manager", status: "applied", source: "manual", channel: "LinkedIn", appliedDate: day(-6), resumeVersion: "PM-v4", history: [{ status: "applied", at: iso(new Date(Date.now() - 6 * 864e5)) }], createdAt: iso(), updatedAt: iso() },
    { id: uid(), company: "Bright Harbor", role: "Associate PM", status: "applied", source: "manual", channel: "Company website", appliedDate: day(-4), history: [{ status: "applied", at: iso(new Date(Date.now() - 4 * 864e5)) }], createdAt: iso(), updatedAt: iso() },
    { id: uid(), company: "Cascade Labs", role: "Product Manager", status: "interview", source: "gmail", contact: "Jordan Lee", appliedDate: day(-18), interviewAt: iso(new Date(Date.now() + 2 * 864e5)), history: [{ status: "applied", at: iso(new Date(Date.now() - 18 * 864e5)) }, { status: "interview", at: iso(new Date(Date.now() - 2 * 864e5)) }], createdAt: iso(), updatedAt: iso() },
    { id: uid(), company: "Fieldwork", role: "PM, Growth", status: "interview", source: "manual", channel: "Referral", appliedDate: day(-12), history: [{ status: "applied", at: iso(new Date(Date.now() - 12 * 864e5)) }, { status: "interview", at: iso(new Date(Date.now() - 1 * 864e5)) }], createdAt: iso(), updatedAt: iso() },
    { id: uid(), company: "Oak & Pine", role: "Product Manager", status: "saved", source: "manual", applyBy: day(3), history: [{ status: "saved", at: iso() }], createdAt: iso(), updatedAt: iso() },
  ],
  courses: [],
  lifeLogs: [],
  events: [],
  reviews: [],
  activity: [],
  notes: [
    { id: uid(), title: "Discovery notes — checkout friction", html: "<p>Users abandon when shipping options appear late. Test earlier estimate.</p>", topic: "Product", tags: ["discovery", "research"], pinned: true, createdAt: iso(new Date(Date.now() - 3 * 864e5)), updatedAt: iso() },
    { id: uid(), title: "Interview story bank", html: "<p>Conflict → action → result templates for behavioural rounds.</p>", topic: "Career", tags: ["interview"], pinned: false, createdAt: iso(new Date(Date.now() - 5 * 864e5)), updatedAt: iso() },
    { id: uid(), title: "Weekly review prompts", html: "<p>What moved the needle? What drained energy? What to cut next week?</p>", topic: "Habits", tags: ["review"], pinned: false, createdAt: iso(new Date(Date.now() - 8 * 864e5)), updatedAt: iso() },
    { id: uid(), title: "API roadmap sketch", html: "<p>Public read endpoints first. Auth later. Keep the client thin.</p>", topic: "Product", tags: ["roadmap"], pinned: false, createdAt: iso(new Date(Date.now() - 1 * 864e5)), updatedAt: iso() },
  ],
  interviewPreps: [
    {
      id: uid(),
      company: "Cascade Labs",
      role: "Product Manager",
      jobPost: "We are hiring a Product Manager to own discovery and delivery for our collaboration suite.",
      analysis: {
        family: "Product",
        seniority: "Mid",
        skills: [
          { name: "discovery", weight: 3, group: "core" },
          { name: "roadmapping", weight: 2, group: "core" },
          { name: "metrics", weight: 2, group: "core" },
        ],
        responsibilities: ["Own discovery", "Ship iteratively", "Align stakeholders"],
        requirements: ["3+ years in product", "Strong written communication"],
        niceToHave: ["B2B SaaS"],
        themes: ["collaboration", "B2B"],
      },
      questions: [
        { id: uid(), text: "Tell me about a time you killed a feature after discovery.", category: "behavioral", status: "confident", recordings: [] },
        { id: uid(), text: "How would you prioritise the next quarter for a collaboration product?", category: "role", status: "todo", recordings: [] },
      ],
      mocks: [],
      notes: "",
      createdAt: iso(),
      updatedAt: iso(),
    },
  ],
  settings: {
    name: "Alex",
    dailyFocusTargetMin: 180,
    weeklyApplicationsTarget: 10,
    followUpDays: 7,
    storePageTitles: true,
    domainCategories: {},
  },
};

const outDir = path.join(process.cwd(), "data");
mkdirSync(outDir, { recursive: true });
const out = path.join(outDir, "marketing-demo.json");
writeFileSync(out, JSON.stringify(db, null, 2));
console.log(out);
