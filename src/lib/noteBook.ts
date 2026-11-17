import { addDays, dateOf, startOfWeek } from "./dates";
import { htmlToText } from "./notes";
import type { DB, Note } from "./types";

export const NOTE_ICONS = ["📝", "💡", "📌", "⭐", "🎯", "🧠", "📚", "💼", "🗣️", "🤝", "💰", "📈", "🛠️", "🧪", "🎨", "📷", "🎬", "🎧", "✈️", "🏃", "🍎", "🙏", "❤️", "🏠", "🌱", "🔥", "⚡", "🧩", "📅", "✅", "❓", "🔒"];

export type DateFilter = "any" | "today" | "week" | "month" | "custom";
export type GroupBy = "none" | "topic" | "date";
export type SortBy = "updated" | "created" | "oldest" | "title";

export interface NoteFilter {
  topic: string | null; // null = all, "" = unsorted, "★" = pinned
  tag: string | null;
  query: string;
  date: DateFilter;
  from: string;
  to: string;
  sort: SortBy;
}

export const PINNED = "★";

export function allTopics(db: DB): string[] {
  const used = new Set(db.notes.map((n) => n.topic).filter((t): t is string => Boolean(t)));
  const ordered = (db.settings.noteTopics ?? []).filter((t) => t.trim());
  return [...ordered, ...[...used].filter((t) => !ordered.includes(t)).sort((a, b) => a.localeCompare(b))];
}

export function allTags(db: DB): { tag: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const n of db.notes) for (const t of n.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

export const noteText = (n: Note) => htmlToText(n.html);

export function filterNotes(notes: Note[], f: NoteFilter, today: string): Note[] {
  const q = f.query.trim().toLowerCase();
  const range: [string, string] | null =
    f.date === "today" ? [today, today]
    : f.date === "week" ? [addDays(today, -6), today]
    : f.date === "month" ? [addDays(today, -29), today]
    : f.date === "custom" && (f.from || f.to) ? [f.from || "0000-00-00", f.to || "9999-12-31"]
    : null;
  const out = notes.filter((n) => {
    if (f.topic === PINNED ? !n.pinned : f.topic !== null && (n.topic ?? "") !== f.topic) return false;
    if (f.tag && !n.tags.includes(f.tag)) return false;
    if (range) {
      const d = dateOf(n.updatedAt);
      const c = dateOf(n.createdAt);
      if (!((d >= range[0] && d <= range[1]) || (c >= range[0] && c <= range[1]))) return false;
    }
    if (q && !`${n.title} ${n.topic ?? ""} ${n.tags.join(" ")} ${noteText(n)}`.toLowerCase().includes(q)) return false;
    return true;
  });
  const by: Record<SortBy, (a: Note, b: Note) => number> = {
    updated: (a, b) => b.updatedAt.localeCompare(a.updatedAt),
    created: (a, b) => b.createdAt.localeCompare(a.createdAt),
    oldest: (a, b) => a.createdAt.localeCompare(b.createdAt),
    title: (a, b) => (a.title || "~").localeCompare(b.title || "~"),
  };
  return out.sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || by[f.sort](a, b));
}

export function dateBucket(iso: string, today: string): string {
  const d = dateOf(iso);
  if (d === today) return "Today";
  if (d === addDays(today, -1)) return "Yesterday";
  if (d >= startOfWeek(today)) return "Earlier this week";
  if (d.slice(0, 7) === today.slice(0, 7)) return "Earlier this month";
  return new Date(`${d}T00:00`).toLocaleDateString([], { month: "long", year: "numeric" });
}

export function groupNotes(notes: Note[], by: GroupBy, today: string, sort: SortBy): { key: string; notes: Note[] }[] {
  if (by === "none") return [{ key: "", notes }];
  const groups = new Map<string, Note[]>();
  for (const n of notes) {
    const key = by === "topic" ? n.topic || "Unsorted" : dateBucket(sort === "updated" ? n.updatedAt : n.createdAt, today);
    groups.set(key, [...(groups.get(key) ?? []), n]);
  }
  const list = [...groups].map(([key, notes]) => ({ key, notes }));
  if (by === "topic") list.sort((a, b) => (a.key === "Unsorted" ? 1 : b.key === "Unsorted" ? -1 : a.key.localeCompare(b.key)));
  return list;
}

export function relativeTime(iso: string, nowMs: number): string {
  const mins = Math.round((nowMs - Date.parse(iso)) / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString([], { month: "short", day: "numeric", year: days > 300 ? "numeric" : undefined });
}

/** Title for untitled quick notes: first line of text, trimmed. */
export function autoTitle(n: Pick<Note, "title" | "html">): string {
  return n.title.trim() || htmlToText(n.html).split("\n")[0].slice(0, 80) || "Untitled note";
}
