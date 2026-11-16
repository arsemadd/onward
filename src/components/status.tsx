import { Archive, Bookmark, CalendarClock, CheckCircle2, CircleDashed, CirclePause, Handshake, PlayCircle, Search, Send, XCircle, type LucideIcon } from "lucide-react";
import { StatusPill, cx, type Tone } from "./ui";
import { addDays, dateOf, daysBetween } from "@/lib/dates";
import type { AppStatus, Application, Course } from "@/lib/types";

/* ---------- career ---------- */

export const APP_STATUS_META: Record<AppStatus, { label: string; tone: Tone; icon: LucideIcon }> = {
  saved: { label: "Saved", tone: "neutral", icon: Bookmark },
  applied: { label: "Applied", tone: "info", icon: Send },
  screening: { label: "Screening", tone: "accent", icon: Search },
  interview: { label: "Interview", tone: "warm", icon: CalendarClock },
  offer: { label: "Offer", tone: "success", icon: Handshake },
  rejected: { label: "Rejected", tone: "danger", icon: XCircle },
  withdrawn: { label: "Withdrawn", tone: "neutral", icon: Archive },
};

export function AppStatusPill({ status }: { status: AppStatus }) {
  const m = APP_STATUS_META[status];
  const Icon = m.icon;
  return <StatusPill tone={m.tone} icon={<Icon size={12} />}>{m.label}</StatusPill>;
}

const STAGES: AppStatus[] = ["saved", "applied", "screening", "interview", "offer"];

/** Five-step progress through the pipeline; closed applications show where they stopped. */
export function StageStepper({ app }: { app: Application }) {
  const closed = app.status === "rejected" || app.status === "withdrawn";
  const reached = closed ? Math.max(0, ...app.history.map((h) => STAGES.indexOf(h.status))) : STAGES.indexOf(app.status);
  return (
    <div className="flex items-center gap-1" title={closed ? `Stopped at ${STAGES[reached]}` : `Stage ${reached + 1} of 5`}>
      {STAGES.map((s, i) => (
        <span key={s} className={cx("h-1.5 flex-1 rounded-full", i <= reached ? (closed ? "bg-faint" : i === STAGES.length - 1 ? "bg-success" : "bg-accent") : "bg-sunken")} />
      ))}
    </div>
  );
}

export interface AppSignal {
  label: string;
  tone: Tone;
}

/** The single most useful thing to know about an application right now. */
export function appSignal(a: Application, today: string, followUpDays: number): AppSignal | null {
  const lastChange = a.history[a.history.length - 1]?.at.slice(0, 10) ?? a.appliedDate ?? a.createdAt.slice(0, 10);
  const idle = Math.max(0, daysBetween(lastChange, today));
  if (a.interviewAt && !["rejected", "withdrawn", "offer"].includes(a.status)) {
    const d = daysBetween(today, dateOf(a.interviewAt));
    if (d >= 0) return { label: d === 0 ? "Interview today" : d === 1 ? "Interview tomorrow" : `Interview in ${d}d`, tone: d <= 1 ? "danger" : "warm" };
  }
  if (a.status === "saved") return idle >= 3 ? { label: `Saved ${idle}d ago — apply or archive`, tone: "warn" } : { label: "Ready to apply", tone: "neutral" };
  if (a.status === "applied" || a.status === "screening") {
    if ((a.nextFollowUp ?? addDays(lastChange, followUpDays)) <= today) return { label: `Follow up · ${idle}d silent`, tone: "warn" };
    if (idle >= 21) return { label: `Likely stale · ${idle}d`, tone: "neutral" };
    return { label: `Waiting ${idle}d`, tone: "info" };
  }
  if (a.status === "offer") return { label: "Decide on offer", tone: "success" };
  return null;
}

/* ---------- learning ---------- */

export const COURSE_STATUS_META: Record<Course["status"], { label: string; tone: Tone; icon: LucideIcon }> = {
  planned: { label: "Planned", tone: "neutral", icon: CircleDashed },
  active: { label: "In progress", tone: "info", icon: PlayCircle },
  paused: { label: "Paused", tone: "warn", icon: CirclePause },
  done: { label: "Completed", tone: "success", icon: CheckCircle2 },
};

export function CourseStatusPill({ status }: { status: Course["status"] }) {
  const m = COURSE_STATUS_META[status];
  const Icon = m.icon;
  return <StatusPill tone={m.tone} icon={<Icon size={12} />}>{m.label}</StatusPill>;
}

/** Are you applying what you learn, or only consuming it? */
export function appliedHealth(c: Course): AppSignal | null {
  if (c.status === "planned" || c.minutes + c.practiceMinutes < 30) return null;
  const practice = c.practiceMinutes / Math.max(1, c.minutes + c.practiceMinutes);
  if (c.outputs.length >= 1 && practice >= 0.3) return { label: "Applying well", tone: "success" };
  if (c.outputs.length >= 1 || practice >= 0.2) return { label: "Building", tone: "info" };
  return { label: "Consuming only", tone: "warn" };
}

/** Days since a course last moved, for "stalled" flags. */
export function courseIdleDays(c: Course, today: string) {
  return Math.max(0, daysBetween(c.updatedAt.slice(0, 10), today));
}
