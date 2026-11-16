export function toDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export const todayStr = () => toDateStr(new Date());

export function parseDate(s: string): Date {
  return new Date(`${s.slice(0, 10)}T00:00:00`);
}

export function addDays(dateStr: string, n: number): string {
  const d = parseDate(dateStr);
  d.setDate(d.getDate() + n);
  return toDateStr(d);
}

export function daysBetween(a: string, b: string): number {
  return Math.round((parseDate(b).getTime() - parseDate(a).getTime()) / 86_400_000);
}

/** Monday-based week start. */
export function startOfWeek(dateStr: string): string {
  const d = parseDate(dateStr);
  const dow = (d.getDay() + 6) % 7;
  return addDays(dateStr, -dow);
}

export function lastNDays(n: number, end = todayStr()): string[] {
  return Array.from({ length: n }, (_, i) => addDays(end, i - n + 1));
}

export function dateOf(iso: string): string {
  return toDateStr(new Date(iso));
}

export function inRange(dateStr: string, from: string, to: string): boolean {
  return dateStr >= from && dateStr <= to;
}

export function fmtMin(min: number): string {
  const m = Math.round(min);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h}h ${m % 60}m` : `${h}h`;
}

export function fmtTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function fmtDate(dateStr: string, opts: Intl.DateTimeFormatOptions = { weekday: "short", month: "short", day: "numeric" }): string {
  return parseDate(dateStr).toLocaleDateString([], opts);
}

export function monthRange(dateStr: string): [string, string] {
  const d = parseDate(dateStr);
  const first = new Date(d.getFullYear(), d.getMonth(), 1);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  return [toDateStr(first), toDateStr(last)];
}

export function yearRange(dateStr: string): [string, string] {
  const y = dateStr.slice(0, 4);
  return [`${y}-01-01`, `${y}-12-31`];
}

export const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export const uid = () => crypto.randomUUID();
export const nowIso = () => new Date().toISOString();
