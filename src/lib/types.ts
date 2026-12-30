export type Area =
  | "career"
  | "learning"
  | "spiritual"
  | "health"
  | "relationships"
  | "finance"
  | "personal";

export const AREAS: { id: Area; label: string; color: string }[] = [
  { id: "career", label: "Career", color: "bg-teal-600" },
  { id: "learning", label: "Learning", color: "bg-sky-500" },
  { id: "spiritual", label: "Spiritual", color: "bg-amber-400" },
  { id: "health", label: "Health", color: "bg-emerald-500" },
  { id: "relationships", label: "Relationships", color: "bg-rose-400" },
  { id: "finance", label: "Finance", color: "bg-lime-600" },
  { id: "personal", label: "Personal", color: "bg-slate-400" },
];

export type GoalLevel = "vision" | "annual" | "monthly";
export type MetricSource = "tasks" | "applications" | "focusMinutes" | "courseOutputs" | "manual";

export interface Goal {
  id: string;
  title: string;
  level: GoalLevel;
  parentId?: string;
  area: Area;
  status: "active" | "done" | "paused";
  targetDate?: string;
  metric?: { target: number; unit: string; source: MetricSource; current?: number };
  why?: string;
  createdAt: string;
}

export type TaskKind = "output" | "consume" | "admin";
export type TaskStatus = "todo" | "done" | "partial" | "blocked";

export interface Task {
  id: string;
  title: string;
  goalId?: string;
  area: Area;
  kind: TaskKind;
  date?: string;
  dueDate?: string;
  estimateMin?: number;
  priority: 1 | 2 | 3;
  status: TaskStatus;
  deferrals: number;
  completedAt?: string;
  createdAt: string;
  source?: string;
  url?: string;
  /** ISO time to send a reminder; cleared reminders are removed, sent ones get `remindedAt`. */
  remindAt?: string;
  remindedAt?: string;
}

export interface Habit {
  id: string;
  title: string;
  area: Area;
  goalId?: string;
  days: number[];
  targetMin?: number;
  timeOfDay?: "morning" | "afternoon" | "evening";
  active: boolean;
  /** Days before this are not counted as missed. */
  startDate?: string;
}

export interface HabitLog {
  id: string;
  habitId: string;
  date: string;
  done: boolean;
}

export type SessionOutcome = "completed" | "partial" | "blocked";

export interface FocusSession {
  id: string;
  start: string;
  end: string;
  plannedMin: number;
  actualMin: number;
  taskId?: string;
  goalId?: string;
  courseId?: string;
  area: Area;
  label: string;
  outcome?: SessionOutcome;
  note?: string;
  distractions: number;
}

export const APP_STATUSES = [
  "saved",
  "applied",
  "screening",
  "interview",
  "offer",
  "rejected",
  "withdrawn",
] as const;
export type AppStatus = (typeof APP_STATUSES)[number];

export interface ResumeFile {
  url: string;
  name: string;
  size: number;
  type: string;
  uploadedAt: string;
}

export interface Application {
  id: string;
  company: string;
  role: string;
  url?: string;
  source?: string;
  contact?: string;
  appliedDate?: string;
  status: AppStatus;
  resumeVersion?: string;
  resumeFile?: ResumeFile;
  coverLetterVersion?: string;
  nextFollowUp?: string;
  interviewAt?: string;
  salary?: string;
  notes?: string;
  history: { status: AppStatus; at: string }[];
  /** Gmail message ids already applied to this application. */
  gmailIds?: string[];
  /** Where you applied: company site, LinkedIn, referral… */
  channel?: string;
  /** For saved jobs: the date you intend to apply by. */
  applyBy?: string;
  remindAt?: string;
  remindedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export const LEARNING_CATEGORIES = [
  "Product management",
  "AI",
  "Machine learning",
  "Marketing",
  "Soft skills",
  "Other",
] as const;
export type LearningCategory = (typeof LEARNING_CATEGORIES)[number];

export interface Course {
  id: string;
  title: string;
  provider: string;
  category: LearningCategory;
  url?: string;
  goalId?: string;
  progress: number;
  minutes: number;
  practiceMinutes: number;
  /** Course notebook as rich-text HTML (older data may be plain text). */
  notes: string;
  /** Dated notes, e.g. written at the end of a focus session. Newest last. */
  noteEntries?: NoteEntry[];
  takeaways: string;
  skills: string[];
  outputs: { id: string; title: string; url?: string; date: string }[];
  assignmentsDone: number;
  assignmentsTotal: number;
  status: "planned" | "active" | "paused" | "done";
  createdAt: string;
  updatedAt: string;
}

export interface NoteEntry {
  id: string;
  date: string;
  html: string;
  createdAt: string;
  updatedAt?: string;
  sessionId?: string;
  minutes?: number;
}

export type LifeArea = "spiritual" | "health" | "relationships";

export interface LifeLog {
  id: string;
  area: LifeArea;
  type: string;
  date: string;
  minutes?: number;
  value?: number;
  note?: string;
  createdAt: string;
}

export interface CalEvent {
  id: string;
  title: string;
  start: string;
  end?: string;
  allDay?: boolean;
  area?: Area;
  location?: string;
  source: "ics" | "manual" | "google";
  externalId?: string;
}

export interface Review {
  id: string;
  kind: "daily" | "weekly";
  date: string;
  wentWell: string;
  attention: string;
  tomorrow: string;
  energy?: number;
  createdAt: string;
}

export type ActivityCategory = "work" | "career" | "learning" | "distraction" | "neutral";

export interface Activity {
  id: string;
  domain: string;
  title?: string;
  start: string;
  end: string;
  seconds: number;
  category: ActivityCategory;
}

export interface BillingProfile {
  legalName: string;
  taxId: string;
  addressLine: string;
  cityCountry: string;
  email: string;
  paymentHeading: string;
  accountHolder: string;
  bic: string;
  iban: string;
  bankAddress: string;
  nextInvoiceNumber: number;
}

export interface WorkProject {
  id: string;
  name: string;
  clientName: string;
  currency: string;
  hourlyRate: number;
  serviceTitle: string;
  legalName?: string;
  companyId?: string;
  vatId?: string;
  billingAddress?: string;
  createdAt: string;
}

export interface TimeEntry {
  id: string;
  projectId: string;
  workedOn: string;
  hours: number;
  description?: string;
  rate: number;
  amount: number;
  kind: "day" | "total";
  invoiceId?: string;
  createdAt: string;
}

export interface InvoiceDocument {
  invoiceNumber: string;
  issuedOn: string;
  from: { name: string; lines: string[] };
  billTo: { name: string; lines: string[] };
  lines: { no: number; description: string; hours: number; amount: number }[];
  currency: string;
  total: number;
  paymentHeading: string;
  paymentLines: string[];
  periodLabel: string;
}

export interface WorkInvoice {
  id: string;
  projectId: string;
  invoiceNumber: string;
  amount: number;
  currency: string;
  issueDate: string;
  dueDate: string;
  status: "issued" | "paid" | "void";
  document: InvoiceDocument;
  periodStart?: string;
  periodEnd?: string;
  createdAt: string;
}

export interface Settings {
  name: string;
  dailyFocusTargetMin: number;
  weeklyApplicationsTarget: number;
  followUpDays: number;
  storePageTitles: boolean;
  domainCategories: Record<string, ActivityCategory>;
  lastWeeklyReview?: string;
  /** Desktop notifications already shown, keyed by notice; shared by every open window. */
  notified?: Record<string, string>;
  /** Note topics in the user's order, including empty ones. */
  noteTopics?: string[];
  /** Printed on invoices. Kept in your data, not in the code. */
  billing?: BillingProfile;
}

export interface Note {
  id: string;
  title: string;
  /** Sanitized rich-text HTML (images, video, embeds allowed). */
  html: string;
  icon?: string;
  /** One topic per note works like a folder; empty means "Unsorted". */
  topic?: string;
  tags: string[];
  pinned?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type QuestionCategory = "opener" | "behavioral" | "role" | "technical" | "motivation" | "closing" | "custom";
export type QuestionStatus = "todo" | "drafted" | "confident";

export interface Recording {
  id: string;
  url: string;
  kind: "audio" | "video";
  durationSec: number;
  /** Only present when the user turned on live transcription. */
  transcript?: string;
  createdAt: string;
}

export interface PrepQuestion {
  id: string;
  text: string;
  category: QuestionCategory;
  /** Which part of the job post this question comes from. */
  why?: string;
  tips?: string[];
  answer?: string;
  status: QuestionStatus;
  recordings: Recording[];
}

export interface MockAnswer {
  questionId: string;
  recording?: Recording;
  durationSec: number;
  rating?: number;
  note?: string;
}

export interface MockSession {
  id: string;
  at: string;
  answers: MockAnswer[];
}

export interface JobAnalysis {
  title?: string;
  family: string;
  seniority: string;
  skills: { name: string; weight: number; group: string }[];
  responsibilities: string[];
  requirements: string[];
  niceToHave: string[];
  themes: string[];
}

export interface InterviewPrep {
  id: string;
  applicationId?: string;
  company: string;
  role: string;
  jobUrl?: string;
  jobPost: string;
  /** Your CV or background summary, used locally to find gaps. */
  background?: string;
  interviewAt?: string;
  analysis?: JobAnalysis;
  questions: PrepQuestion[];
  mocks: MockSession[];
  notes?: string;
  archived?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DB {
  goals: Goal[];
  tasks: Task[];
  habits: Habit[];
  habitLogs: HabitLog[];
  sessions: FocusSession[];
  applications: Application[];
  courses: Course[];
  lifeLogs: LifeLog[];
  events: CalEvent[];
  reviews: Review[];
  activity: Activity[];
  notes: Note[];
  interviewPreps: InterviewPrep[];
  workProjects: WorkProject[];
  timeEntries: TimeEntry[];
  workInvoices: WorkInvoice[];
  settings: Settings;
}

export type Collection = Exclude<keyof DB, "settings">;

export const COLLECTIONS: Collection[] = [
  "goals",
  "tasks",
  "habits",
  "habitLogs",
  "sessions",
  "applications",
  "courses",
  "lifeLogs",
  "events",
  "reviews",
  "activity",
  "notes",
  "interviewPreps",
  "workProjects",
  "timeEntries",
  "workInvoices",
];

export type ItemOf<C extends Collection> = DB[C][number];
