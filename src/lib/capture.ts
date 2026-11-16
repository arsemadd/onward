import { guessArea, guessKind, normalizeDomain, parseJobTitle } from "./classify";
import { addDays, parseDate } from "./dates";
import type { Area, LifeArea } from "./types";

export type CaptureKind = "task" | "job" | "course" | "event" | "life";

export interface CaptureDraft {
  kind: CaptureKind;
  title: string;
  area: Area;
  date?: string;
  time?: string;
  estimateMin?: number;
  priority: 1 | 2 | 3;
  url?: string;
  company?: string;
  role?: string;
  lifeArea?: LifeArea;
  lifeType?: string;
  minutes?: number;
  value?: number;
}

const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const JOB_HOSTS = /(linkedin\.com\/jobs|indeed\.|glassdoor\.|wellfound\.|lever\.co|greenhouse\.io|workable\.|remoteok|weworkremotely|ashbyhq|smartrecruiters|\/careers?\/|\/jobs?\/)/i;
const COURSE_HOSTS = /(coursera\.|udemy\.|edx\.|deeplearning\.ai|udacity\.|skillshare\.|pluralsight\.|khanacademy\.|freecodecamp\.)/i;

const LIFE: { re: RegExp; area: LifeArea; type: string }[] = [
  { re: /\b(gym|workout|worked out|lifted|ran|run|jog(ged)?)\b/i, area: "health", type: "Workout" },
  { re: /\b(walk(ed)?)\b/i, area: "health", type: "Walk" },
  { re: /\b(cook(ed)?|meal prep)\b/i, area: "health", type: "Cooking" },
  { re: /\b(slept|sleep)\b/i, area: "health", type: "Sleep" },
  { re: /\b(bible|scripture|read (psalm|proverbs|john|genesis))\b/i, area: "spiritual", type: "Bible reading" },
  { re: /\b(pray(ed)?|prayer)\b/i, area: "spiritual", type: "Prayer" },
  { re: /\b(church|service|worship)\b/i, area: "spiritual", type: "Church" },
  { re: /\b(family|mom|dad|sister|brother)\b/i, area: "relationships", type: "Family time" },
  { re: /\b(met|meet up|hung out|coffee with|dinner with|lunch with|called|friend)\b/i, area: "relationships", type: "Friend meeting" },
];

function nextWeekday(today: string, target: number) {
  const cur = parseDate(today).getDay();
  const diff = (target - cur + 7) % 7 || 7;
  return addDays(today, diff);
}

function titleFromUrl(url: string) {
  const slug = url.replace(/[?#].*$/, "").split("/").filter(Boolean).pop() ?? "";
  if (slug.includes(".")) return "";
  const words = slug.replace(/%20/g, " ").replace(/[-_]+/g, " ").trim();
  return words ? words[0].toUpperCase() + words.slice(1) : "";
}

/** Interprets free text from the quick-capture box. Pure; always overridable in the UI. */
export function parseCapture(input: string, today: string, forced?: CaptureKind): CaptureDraft {
  let text = ` ${input.trim()} `;
  const take = (re: RegExp) => {
    const m = text.match(re);
    if (m) text = text.replace(m[0], " ");
    return m;
  };

  let kind: CaptureKind | undefined = forced;
  const prefix = take(/^\s*(task|job|course|event|log)\s*:\s*/i);
  if (prefix && !forced) kind = prefix[1].toLowerCase() === "log" ? "life" : (prefix[1].toLowerCase() as CaptureKind);

  const url = take(/https?:\/\/\S+/i)?.[0];

  let priority: CaptureDraft["priority"] = 2;
  if (take(/\s(!{1,3}|urgent|important)(?=\s)/i)) priority = 1;

  let date: string | undefined;
  if (take(/\s(today|tonight)(?=\s)/i)) date = today;
  else if (take(/\s(tomorrow|tmrw|tmr)(?=\s)/i)) date = addDays(today, 1);
  else if (take(/\snext week(?=\s)/i)) date = nextWeekday(today, 1);
  else {
    const inDays = take(/\sin (\d+) days?(?=\s)/i);
    if (inDays) date = addDays(today, Number(inDays[1]));
    const wd = !inDays && take(new RegExp(`\\s(?:on )?(${DAYS.join("|")}|${DAYS.map((d) => d.slice(0, 3)).join("|")})(?=\\s)`, "i"));
    if (wd) date = nextWeekday(today, DAYS.findIndex((d) => d.startsWith(wd[1].toLowerCase().slice(0, 3))));
  }
  const dateWord = date !== undefined;

  let time: string | undefined;
  const t12 = take(/\s(?:at )?(\d{1,2})(?::(\d{2}))?\s?(am|pm)(?=\s)/i);
  const t24 = !t12 && take(/\s(?:at )(\d{1,2}):(\d{2})(?=\s)/i);
  if (t12) {
    let h = Number(t12[1]) % 12;
    if (t12[3].toLowerCase() === "pm") h += 12;
    time = `${String(h).padStart(2, "0")}:${t12[2] ?? "00"}`;
  } else if (t24) {
    time = `${t24[1].padStart(2, "0")}:${t24[2]}`;
  }

  let minutes: number | undefined;
  const dur = take(/\s(?:for )?(\d+(?:\.\d+)?)\s?(h|hr|hrs|hours?|m|min|mins|minutes?)(?=\s)/i);
  if (dur) minutes = Math.round(Number(dur[1]) * (dur[2].toLowerCase().startsWith("h") ? 60 : 1));

  const title = text.replace(/\s+/g, " ").trim().replace(/^[-–,:]\s*/, "");
  const life = LIFE.find((l) => l.re.test(title));

  if (!kind) {
    if (url && JOB_HOSTS.test(url)) kind = "job";
    else if (url && COURSE_HOSTS.test(url)) kind = "course";
    else if (/^(apply|applied)\b/i.test(title) || /^(job|role|position)\b/i.test(title)) kind = "job";
    else if (/^(course|learn|study)\b/i.test(title) && url) kind = "course";
    else if (time) kind = "event";
    else if (life && !dateWord && (minutes || /\b(did|went|had|ed)\b|ed\b/i.test(title) || title.split(" ").length <= 3)) kind = "life";
    else kind = "task";
  }

  const base: CaptureDraft = { kind, title: title || input.trim(), area: guessArea(title), priority, date, time, url };

  if (kind === "job") {
    const cleaned = title.replace(/^(apply|applied)( (to|for))?\s*/i, "").replace(/^(job|role|position)\s*:?\s*/i, "");
    const parsed = parseJobTitle(cleaned, url ?? "");
    const board = url ? normalizeDomain(url) : "";
    return { ...base, area: "career", company: parsed.company || (url && !JOB_HOSTS.test(url) ? board : ""), role: parsed.role || cleaned || (board ? `Job from ${board}` : "") };
  }
  if (kind === "course") return { ...base, area: "learning", title: title.replace(/^(course|learn|study)\s*:?\s*/i, "") || (url ? titleFromUrl(url) : "") || "Untitled course" };
  if (kind === "life") {
    const l = life ?? { area: "health" as LifeArea, type: "Note" };
    const isSleep = l.type === "Sleep";
    return { ...base, area: l.area, lifeArea: l.area, lifeType: l.type, minutes: isSleep ? undefined : minutes, value: isSleep && minutes ? minutes / 60 : undefined, date: date ?? today };
  }
  if (kind === "event") return { ...base, date: date ?? today, time: time ?? "09:00", estimateMin: minutes ?? 60 };
  return { ...base, area: guessArea(title, "personal"), estimateMin: minutes, date: date ?? (priority === 1 ? today : undefined) };
}

export function describeDraft(d: CaptureDraft): string[] {
  const parts: string[] = [];
  if (d.kind === "job") parts.push(d.role || "Role", d.company ? `at ${d.company}` : "company unknown");
  if (d.kind === "life") parts.push(d.lifeType ?? "Log", d.minutes ? `${d.minutes} min` : "", d.value ? `${d.value.toFixed(1)} h` : "");
  if (d.date) parts.push(d.date);
  if (d.time) parts.push(d.time);
  if (d.kind === "task" && d.estimateMin) parts.push(`${d.estimateMin} min`);
  if (d.kind === "task") parts.push(guessKind(d.title));
  if (d.priority === 1 && d.kind === "task") parts.push("high priority");
  return parts.filter(Boolean);
}
