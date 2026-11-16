import { addDays, dateOf, fmtDate, fmtTime } from "./dates";
import type { DB, Task } from "./types";

export type ReminderPreset = "none" | "morning" | "evening" | "custom";

export const REMINDER_PRESETS: { value: ReminderPreset; label: string }[] = [
  { value: "none", label: "No reminder" },
  { value: "morning", label: "Morning of · 9:00" },
  { value: "evening", label: "Evening before · 20:00" },
  { value: "custom", label: "Pick a time" },
];

/** Plans for a future day get a reminder by default; same-day tasks don't. */
export const defaultPreset = (date: string | undefined, today: string): ReminderPreset => (date && date > today ? "morning" : "none");

/** `custom` is a datetime-local value ("2026-11-17T14:30"). */
export function reminderIso(date: string | undefined, preset: ReminderPreset, custom = ""): string | undefined {
  if (preset === "none") return undefined;
  if (preset === "custom") {
    const t = Date.parse(custom);
    return Number.isNaN(t) ? undefined : new Date(t).toISOString();
  }
  if (!date) return undefined;
  if (preset === "morning") return new Date(`${date}T09:00`).toISOString();
  return new Date(`${addDays(date, -1)}T20:00`).toISOString();
}

export function toLocalInput(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function askNotificationPermission() {
  if (typeof Notification !== "undefined" && Notification.permission === "default") void Notification.requestPermission();
}

export function describeReminder(iso: string, today: string): string {
  const d = dateOf(iso);
  const day = d === today ? "today" : d === addDays(today, 1) ? "tomorrow" : d === addDays(today, -1) ? "yesterday" : fmtDate(d, { weekday: "short", day: "numeric", month: "short" });
  return `${day} ${fmtTime(iso)}`;
}

const URL_RE = /\(?\s*(https?:\/\/[^\s)]+)\s*\)?/i;

/** Pulls a pasted URL out of a task title so the title stays readable. */
export function splitUrl(title: string): { title: string; url?: string } {
  const m = title.match(URL_RE);
  if (!m) return { title: title.trim() };
  const rest = title.replace(m[0], " ").replace(/\s+/g, " ").trim();
  return { title: rest || m[1], url: m[1] };
}

export function normalizeUrl(raw: string): string | undefined {
  const s = raw.trim();
  if (!s) return undefined;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`;
  try {
    const u = new URL(withScheme);
    return u.protocol === "http:" || u.protocol === "https:" ? u.href : undefined;
  } catch {
    return undefined;
  }
}

export function taskLink(task: Task): string | undefined {
  return task.url ?? splitUrl(task.title).url;
}

export function dueReminders(db: DB, nowMs: number): Task[] {
  return db.tasks.filter((t) => t.remindAt && !t.remindedAt && t.status !== "done" && Date.parse(t.remindAt) <= nowMs);
}

/** Reschedules a task and moves its reminder by the same number of days; a reminder that would land in the past is dropped. */
export function moveTask(task: Task, date: string, nowMs: number, deferred = true): Task {
  const next: Task = { ...task, date, deferrals: task.deferrals + (deferred ? 1 : 0) };
  if (task.remindAt && task.date) {
    const shifted = new Date(task.remindAt);
    shifted.setDate(shifted.getDate() + Math.round((Date.parse(`${date}T00:00`) - Date.parse(`${task.date}T00:00`)) / 86_400_000));
    if (shifted.getTime() > nowMs) {
      next.remindAt = shifted.toISOString();
      next.remindedAt = undefined;
    } else {
      next.remindAt = undefined;
      next.remindedAt = undefined;
    }
  }
  return next;
}
