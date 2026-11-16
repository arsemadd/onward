import { guessArea } from "./classify";
import type { CalEvent } from "./types";

function parseIcsDate(value: string, params: string): { iso: string; allDay: boolean } {
  if (/VALUE=DATE(;|$)/.test(params) || /^\d{8}$/.test(value)) {
    return { iso: `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}T00:00:00`, allDay: true };
  }
  const m = value.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/);
  if (!m) return { iso: new Date(value).toISOString(), allDay: false };
  const [, y, mo, d, h, mi, s, z] = m;
  const date = z
    ? new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +s))
    : new Date(+y, +mo - 1, +d, +h, +mi, +s);
  return { iso: date.toISOString(), allDay: false };
}

/**
 * Minimal RFC 5545 reader for Google Calendar exports. Recurring events are
 * imported as their first occurrence only; live sync via the Calendar API replaces this.
 */
export function parseIcs(text: string): CalEvent[] {
  const lines = text.replace(/\r\n[ \t]/g, "").replace(/\n[ \t]/g, "").split(/\r?\n/);
  const events: CalEvent[] = [];
  let cur: Record<string, { value: string; params: string }> | null = null;

  for (const line of lines) {
    if (line === "BEGIN:VEVENT") cur = {};
    else if (line === "END:VEVENT" && cur) {
      if (cur.DTSTART && cur.SUMMARY) {
        const start = parseIcsDate(cur.DTSTART.value, cur.DTSTART.params);
        const end = cur.DTEND ? parseIcsDate(cur.DTEND.value, cur.DTEND.params) : undefined;
        const title = cur.SUMMARY.value.replace(/\\,/g, ",").replace(/\\n/g, " ").replace(/\\;/g, ";");
        events.push({
          id: crypto.randomUUID(),
          title,
          start: start.iso,
          end: end?.iso,
          allDay: start.allDay,
          location: cur.LOCATION?.value.replace(/\\,/g, ","),
          area: guessArea(title, "personal"),
          source: "ics",
          externalId: cur.UID?.value,
        });
      }
      cur = null;
    } else if (cur) {
      const idx = line.indexOf(":");
      if (idx < 0) continue;
      const [name, ...params] = line.slice(0, idx).split(";");
      cur[name] = { value: line.slice(idx + 1), params: params.join(";") };
    }
  }
  return events;
}
