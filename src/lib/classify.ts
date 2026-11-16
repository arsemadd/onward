import type { ActivityCategory, Area, TaskKind } from "./types";

export function normalizeDomain(input: string): string {
  try {
    const host = input.includes("://") ? new URL(input).hostname : input;
    return host.replace(/^www\./, "").toLowerCase();
  } catch {
    return input.toLowerCase();
  }
}

/** Matches exact domains and parent domains, e.g. "jobs.lever.co" → "lever.co". */
export function categorizeDomain(domain: string, map: Record<string, ActivityCategory>): ActivityCategory {
  const parts = normalizeDomain(domain).split(".");
  for (let i = 0; i < parts.length - 1; i++) {
    const hit = map[parts.slice(i).join(".")];
    if (hit) return hit;
  }
  return map[domain] ?? "neutral";
}

const SITE_SUFFIX = /\s*[|\-–—]\s*(LinkedIn|Indeed(\.com)?|Glassdoor|Wellfound|Remote OK|We Work Remotely|Upwork|Workable|Greenhouse|Lever)\s*$/i;

/** Best-effort role/company extraction from a job page title. Always user-editable afterwards. */
export function parseJobTitle(title: string, url = ""): { role: string; company: string } {
  let t = title.replace(/^\(\d+\)\s*/, "").replace(SITE_SUFFIX, "").trim();
  t = t.replace(SITE_SUFFIX, "").trim();

  const pipe = t.split(/\s+\|\s+/);
  if (pipe.length >= 2) return { role: pipe[0], company: pipe[1] };

  const at = t.match(/^(.+?)\s+(?:at|@)\s+(.+)$/i);
  if (at) return { role: at[1], company: at[2] };

  const dash = t.split(/\s+[-–—]\s+/);
  if (dash.length >= 2) return { role: dash[0], company: dash[1] };

  const host = normalizeDomain(url);
  const ats = host.match(/^(?:jobs|boards|apply)\.(?:lever\.co|greenhouse\.io)$/) ? url.split("/")[3] : "";
  return { role: t, company: ats || "" };
}

export interface ParsedJobEmail {
  company?: string;
  role?: string;
  kind: "confirmation" | "interview" | "rejection" | "offer" | "unknown";
  url?: string;
}

/**
 * Extracts application details from a pasted employer/ATS email. The same function
 * will run on Gmail messages once the Gmail integration is connected.
 */
export function parseJobEmail(text: string): ParsedJobEmail {
  const t = text.replace(/\s+/g, " ");
  const kind: ParsedJobEmail["kind"] = /\b(offer letter|pleased to offer|extend (you )?an offer)\b/i.test(t)
    ? "offer"
    : /\b(interview|schedule a (call|chat)|next steps? .*call|availability for)\b/i.test(t)
      ? "interview"
      : /\b(unfortunately|not (be )?moving forward|other candidates|decided not to)\b/i.test(t)
        ? "rejection"
        : /\b(thank(s| you) for (applying|your application|your interest)|application (has been )?received|we('ve| have) received your application)\b/i.test(t)
          ? "confirmation"
          : "unknown";

  const patterns: RegExp[] = [
    /(?:applying|application|applied|interest) (?:for|to) (?:the )?(?<role>[^.,!\n]{3,80}?) (?:position |role |job )?(?:at|with) (?<company>[A-Z][\w&.\- ]{1,50}?)(?:[.,!]| -| has| and| we|$)/,
    /(?:position|role) of (?<role>[^.,!\n]{3,80}?) at (?<company>[A-Z][\w&.\- ]{1,50}?)(?:[.,!]|$)/,
    /(?<role>[A-Z][^.,!\n]{3,80}?) (?:position|role) at (?<company>[A-Z][\w&.\- ]{1,50}?)(?:[.,!]|$)/,
    /(?:applying|application) to (?<company>[A-Z][\w&.\- ]{1,50}?)(?:[.,!]| for| -|$)/,
    /(?:Thank you|Thanks) for (?:your interest in|applying to) (?<company>[A-Z][\w&.\- ]{1,50}?)(?:[.,!]|$)/,
  ];
  let company: string | undefined;
  let role: string | undefined;
  for (const re of patterns) {
    const m = t.match(re);
    if (m?.groups) {
      company ??= m.groups.company?.trim();
      role ??= m.groups.role?.trim();
      if (company && role) break;
    }
  }
  const url = t.match(/https?:\/\/[^\s)>"]+/)?.[0];
  return { company, role, kind, url };
}

const KEYWORDS: [RegExp, Area][] = [
  [/\b(apply|application|interview|resume|cv|cover letter|recruiter|job|linkedin|portfolio|salary)\b/i, "career"],
  [/\b(course|lesson|study|learn|tutorial|read(ing)? (paper|book)|module|ai|ml|llm|mcp|agent|python|sql)\b/i, "learning"],
  [/\b(bible|pray|prayer|church|devotion|worship|scripture)\b/i, "spiritual"],
  [/\b(gym|workout|run|walk|cook|meal|sleep|doctor|stretch|exercise)\b/i, "health"],
  [/\b(friend|family|mom|dad|call|birthday|dinner with|date|visit)\b/i, "relationships"],
  [/\b(budget|invoice|pay|bill|bank|savings|tax|expense|income|client)\b/i, "finance"],
];

export function guessArea(title: string, fallback: Area = "personal"): Area {
  for (const [re, area] of KEYWORDS) if (re.test(title)) return area;
  return fallback;
}

export function guessKind(title: string): TaskKind {
  if (/\b(watch|read|lesson|course|listen|research|browse|explore)\b/i.test(title)) return "consume";
  if (/\b(email|reply|schedule|book|pay|organize|update|clean|admin|file)\b/i.test(title)) return "admin";
  return "output";
}
