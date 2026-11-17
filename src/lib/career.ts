import { nowIso, uid } from "./dates";
import type { AppStatus, Application } from "./types";

export function newApp(partial: Partial<Application>): Application {
  const now = nowIso();
  const status = partial.status ?? "saved";
  return { id: uid(), company: "", role: "", status, history: [{ status, at: now }], createdAt: now, updatedAt: now, ...partial };
}

export function withStatus(app: Application, status: AppStatus, today: string): Application {
  const now = nowIso();
  return {
    ...app,
    status,
    appliedDate: status !== "saved" && !app.appliedDate ? today : app.appliedDate,
    updatedAt: now,
    history: app.status === status ? app.history : [...app.history, { status, at: now }],
  };
}

const JOB_BOARDS = /^(linkedin|indeed|glassdoor|wellfound|angel|upwork|ziprecruiter|monster|dice|remoteok|weworkremotely|otta|bayt|naukri|google|jobs|careers)$/i;
const ATS_HOSTS = /(greenhouse\.io|lever\.co|workable\.com|ashbyhq\.com|smartrecruiters\.com|recruitee\.com|breezy\.hr|bamboohr\.com|myworkdayjobs\.com|teamtailor\.com)$/i;

const titleCase = (s: string) => s.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

/** Best-effort company name from a job link; job boards return nothing because the host isn't the employer. */
export function companyFromUrl(raw: string): string | undefined {
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`);
  } catch {
    return undefined;
  }
  const host = u.hostname.replace(/^www\./, "").toLowerCase();
  if (ATS_HOSTS.test(host)) {
    const sub = host.split(".")[0];
    const seg = u.pathname.split("/").filter(Boolean)[0];
    const name = ["boards", "jobs", "apply", "careers", "job-boards"].includes(sub) ? seg : sub;
    return name ? titleCase(name) : undefined;
  }
  const parts = host.split(".");
  if (parts.length > 2 && ["co", "com", "ac", "org", "net"].includes(parts[parts.length - 2])) parts.pop();
  const base = parts.length > 2 && ["careers", "jobs", "apply", "work", "join"].includes(parts[0]) ? parts[1] : parts[parts.length - 2] ?? parts[0];
  return base && !JOB_BOARDS.test(base) ? titleCase(base) : undefined;
}

/** ISO → value for <input type="datetime-local"> in the user's timezone. */
export function toLocalInput(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  const off = d.getTimezoneOffset() * 60_000;
  return new Date(d.getTime() - off).toISOString().slice(0, 16);
}
