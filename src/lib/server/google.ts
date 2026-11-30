import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";
import { promises as fs } from "fs";
import path from "path";
import { newApp, withStatus } from "../career";
import { guessArea, parseJobEmail } from "../classify";
import { nowIso, todayStr } from "../dates";
import type { AppStatus, CalEvent } from "../types";
import { cloudEnabled, getDoc, putDoc } from "./cloud";
import { secretKey } from "./secret";
import { DATA_DIR, mutate } from "./store";

/**
 * Google (Gmail + Calendar) via the user's own OAuth client.
 * Read-only scopes; tokens are encrypted at rest (data/google.json locally, the Supabase row when deployed).
 */
export const SCOPES = ["https://www.googleapis.com/auth/gmail.readonly", "https://www.googleapis.com/auth/calendar.readonly", "openid", "email"];

const FILE = path.join(DATA_DIR, "google.json");

export interface EmailLogEntry {
  id: string;
  at: string;
  from: string;
  subject: string;
  kind: string;
  action: string;
}

interface GoogleState {
  clientId?: string;
  clientSecret?: string;
  /** AES-GCM encrypted JSON of { refresh, access, expiresAt }. */
  tokens?: string;
  email?: string;
  connectedAt?: string;
  lastSync?: string;
  lastError?: string;
  processed: string[];
  log: EmailLogEntry[];
  /** In-flight OAuth sign-in; kept in storage because the callback may hit another server instance. */
  pending?: { state: string; verifier: string; redirectUri: string; at: number };
}

interface Tokens {
  refresh: string;
  access: string;
  expiresAt: number;
}

const g = globalThis as unknown as { __dmGoogleSyncing?: Promise<unknown> };

/* ---------- storage ---------- */

const key = secretKey;

async function encrypt(data: unknown): Promise<string> {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", await key(), iv);
  const body = Buffer.concat([c.update(JSON.stringify(data), "utf8"), c.final()]);
  return [iv, c.getAuthTag(), body].map((b) => b.toString("base64")).join(".");
}

async function decrypt<T>(blob: string): Promise<T> {
  const [iv, tag, body] = blob.split(".").map((s) => Buffer.from(s, "base64"));
  const d = createDecipheriv("aes-256-gcm", await key(), iv);
  d.setAuthTag(tag);
  return JSON.parse(Buffer.concat([d.update(body), d.final()]).toString("utf8")) as T;
}

async function load(): Promise<GoogleState> {
  if (cloudEnabled) return { processed: [], log: [], ...(await getDoc<Partial<GoogleState>>("google"))?.data };
  try {
    const s = JSON.parse(await fs.readFile(/*turbopackIgnore: true*/ FILE, "utf8")) as Partial<GoogleState>;
    return { processed: [], log: [], ...s };
  } catch {
    return { processed: [], log: [] };
  }
}

async function save(s: GoogleState) {
  if (cloudEnabled) {
    for (let i = 0; i < 4; i++) if (await putDoc("google", s, (await getDoc("google"))?.version ?? null)) return;
    throw new Error("Couldn't save Google connection state.");
  }
  await fs.mkdir(/*turbopackIgnore: true*/ DATA_DIR, { recursive: true });
  await fs.writeFile(/*turbopackIgnore: true*/ FILE, JSON.stringify(s, null, 2), { encoding: "utf8", mode: 0o600 });
}

function creds(s: GoogleState) {
  return { clientId: process.env.GOOGLE_CLIENT_ID ?? s.clientId, clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? s.clientSecret };
}

/* ---------- public status ---------- */

export async function status() {
  const s = await load();
  const c = creds(s);
  return {
    configured: Boolean(c.clientId && c.clientSecret),
    fromEnv: Boolean(process.env.GOOGLE_CLIENT_ID),
    connected: Boolean(s.tokens),
    email: s.email,
    connectedAt: s.connectedAt,
    lastSync: s.lastSync,
    lastError: s.lastError,
    log: s.log.slice(0, 20),
  };
}

export async function setConfig(clientId: string, clientSecret: string) {
  const s = await load();
  await save({ ...s, clientId: clientId.trim(), clientSecret: clientSecret.trim() });
}

/* ---------- OAuth ---------- */

export async function authUrl(redirectUri: string): Promise<string> {
  const s = await load();
  const { clientId } = creds(s);
  if (!clientId) throw new Error("Add your Google OAuth client ID in Settings first.");
  const state = randomBytes(16).toString("hex");
  const verifier = randomBytes(32).toString("base64url");
  await save({ ...s, pending: { state, verifier, redirectUri, at: Date.now() } });
  const p = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
}

async function tokenRequest(body: Record<string, string>) {
  const res = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(body) });
  const data = (await res.json()) as { access_token?: string; refresh_token?: string; expires_in?: number; error?: string; error_description?: string };
  if (!res.ok || !data.access_token) throw new Error(data.error_description || data.error || `Token request failed (${res.status})`);
  return data;
}

export async function handleCallback(code: string, state: string) {
  const s = await load();
  const pending = s.pending;
  if (!pending || pending.state !== state || Date.now() - pending.at > 10 * 60_000) throw new Error("This sign-in link expired. Start again from Settings.");
  s.pending = undefined;
  const { clientId, clientSecret } = creds(s);
  const data = await tokenRequest({ code, client_id: clientId!, client_secret: clientSecret!, redirect_uri: pending.redirectUri, grant_type: "authorization_code", code_verifier: pending.verifier });
  if (!data.refresh_token) throw new Error("Google didn't return a refresh token. Remove Daymark's access at myaccount.google.com/permissions and try again.");
  const tokens: Tokens = { refresh: data.refresh_token, access: data.access_token!, expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000 };
  await save({ ...s, tokens: await encrypt(tokens), email: await accountEmail(tokens.access), connectedAt: nowIso(), lastError: undefined });
}

async function accessToken(s: GoogleState): Promise<string> {
  if (!s.tokens) throw new Error("Google is not connected.");
  const t = await decrypt<Tokens>(s.tokens);
  if (t.expiresAt - 60_000 > Date.now()) return t.access;
  const { clientId, clientSecret } = creds(s);
  const data = await tokenRequest({ refresh_token: t.refresh, client_id: clientId!, client_secret: clientSecret!, grant_type: "refresh_token" });
  const next: Tokens = { ...t, access: data.access_token!, expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000 };
  s.tokens = await encrypt(next);
  return next.access;
}

export async function disconnect() {
  const s = await load();
  if (s.tokens) {
    try {
      const t = await decrypt<Tokens>(s.tokens);
      await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(t.refresh)}`, { method: "POST" });
    } catch {
      /* revoke is best-effort; local tokens are deleted regardless */
    }
  }
  await save({ clientId: s.clientId, clientSecret: s.clientSecret, processed: [], log: [] });
  await mutate((db) => {
    db.events = db.events.filter((e) => e.source !== "google");
  });
}

/* ---------- sync ---------- */

async function api<T>(token: string, url: string): Promise<T> {
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) {
    const body = await res.text();
    let message = body.slice(0, 200);
    try {
      message = (JSON.parse(body) as { error?: { message?: string } }).error?.message ?? message;
    } catch {
      /* not JSON */
    }
    if (/has not been used|is disabled/i.test(message)) {
      const apiName = url.includes("gmail") ? "Gmail API" : "Google Calendar API";
      const project = message.match(/project (\d+)/)?.[1];
      throw new Error(`The ${apiName} is turned off in your Google Cloud project${project ? ` (${project})` : ""}. Enable it under APIs & Services → Library, wait a minute, then sync again.`);
    }
    throw new Error(`Google ${res.status}: ${message}`);
  }
  return (await res.json()) as T;
}

async function accountEmail(token: string): Promise<string | undefined> {
  const res = await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { Authorization: `Bearer ${token}` } });
  return res.ok ? ((await res.json()) as { email?: string }).email : undefined;
}

const GMAIL_QUERY =
  'newer_than:45d -category:promotions (subject:(application OR applying OR applied OR interview OR offer OR candidacy OR "next steps") OR from:(greenhouse.io OR lever.co OR myworkday.com OR workablemail.com OR ashbyhq.com OR smartrecruiters.com OR icims.com OR jobvite.com))';

function companyFromSender(from: string): string | undefined {
  const name = from.replace(/<.*>/, "").replace(/["']/g, "").trim();
  const cleaned = name.replace(/\b(careers?|recruiting|talent( acquisition)?|hiring( team)?|jobs?|team|hr|no-?reply|notifications?)\b/gi, "").replace(/[@|·-]+/g, " ").replace(/\s+/g, " ").trim();
  if (cleaned && !/greenhouse|lever|workday|workable|ashby|smartrecruiters|icims|jobvite|linkedin/i.test(cleaned)) return cleaned;
  const domain = from.match(/@([\w.-]+)/)?.[1];
  if (!domain || /gmail|greenhouse|lever|workday|workable|ashby|smartrecruiters|icims|jobvite|linkedin/i.test(domain)) return undefined;
  const base = domain.split(".").slice(-2, -1)[0];
  return base ? base[0].toUpperCase() + base.slice(1) : undefined;
}

const KIND_STATUS: Record<string, AppStatus> = { confirmation: "applied", interview: "interview", rejection: "rejected", offer: "offer" };
const RANK: AppStatus[] = ["saved", "applied", "screening", "interview", "offer"];

async function syncGmail(s: GoogleState, token: string) {
  const list = await api<{ messages?: { id: string }[] }>(token, `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=40&q=${encodeURIComponent(GMAIL_QUERY)}`);
  const seen = new Set(s.processed);
  const fresh = (list.messages ?? []).filter((m) => !seen.has(m.id)).reverse();
  let changed = 0;
  for (const m of fresh) {
    const msg = await api<{ id: string; snippet?: string; internalDate?: string; payload?: { headers?: { name: string; value: string }[] } }>(
      token,
      `https://gmail.googleapis.com/gmail/v1/users/me/messages/${m.id}?format=metadata&metadataHeaders=Subject&metadataHeaders=From`,
    );
    const header = (n: string) => msg.payload?.headers?.find((h) => h.name.toLowerCase() === n.toLowerCase())?.value ?? "";
    const subject = header("Subject");
    const from = header("From");
    const at = msg.internalDate ? new Date(Number(msg.internalDate)).toISOString() : nowIso();
    const parsed = parseJobEmail(`${subject}. ${msg.snippet ?? ""}`);
    s.processed.unshift(m.id);
    if (parsed.kind === "unknown") continue;
    const company = parsed.company ?? companyFromSender(from);
    if (!company) continue;
    const status = KIND_STATUS[parsed.kind];
    const action = await mutate((db) => {
      const existing = db.applications.find((a) => a.company.toLowerCase() === company.toLowerCase() && (!parsed.role || !a.role || a.role.toLowerCase() === parsed.role.toLowerCase()));
      if (existing) {
        if (existing.gmailIds?.includes(m.id)) return "";
        const forward = status === "rejected" || RANK.indexOf(status) > RANK.indexOf(existing.status);
        const next = forward ? withStatus(existing, status, todayStr()) : { ...existing };
        next.gmailIds = [...(existing.gmailIds ?? []), m.id];
        if (!next.appliedDate && status !== "rejected") next.appliedDate = at.slice(0, 10);
        if (status === "interview" && !next.notes?.includes(subject)) next.notes = [existing.notes, `Gmail: ${subject}`].filter(Boolean).join("\n");
        Object.assign(existing, next);
        return forward ? `Moved ${existing.role || "application"} at ${existing.company} to ${status}` : `Linked to ${existing.company}`;
      }
      if (status === "rejected") return "";
      db.applications.push(newApp({ company, role: parsed.role ?? "", status, appliedDate: at.slice(0, 10), url: parsed.url, source: "gmail", gmailIds: [m.id], history: [{ status, at }] }));
      return `Added ${parsed.role ? `${parsed.role} at ` : ""}${company} as ${status}`;
    });
    if (action) {
      changed++;
      s.log.unshift({ id: m.id, at, from: from.replace(/<.*>/, "").trim(), subject: subject.slice(0, 140), kind: parsed.kind, action });
    }
  }
  s.processed = s.processed.slice(0, 2000);
  s.log = s.log.slice(0, 100);
  return changed;
}

async function syncCalendar(token: string) {
  const from = new Date(Date.now() - 7 * 86_400_000);
  const to = new Date(Date.now() + 30 * 86_400_000);
  type GEvent = { id: string; status?: string; summary?: string; location?: string; start?: { dateTime?: string; date?: string }; end?: { dateTime?: string; date?: string } };
  const data = await api<{ items?: GEvent[] }>(
    token,
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?singleEvents=true&orderBy=startTime&maxResults=250&timeMin=${from.toISOString()}&timeMax=${to.toISOString()}`,
  );
  const events: CalEvent[] = (data.items ?? [])
    .filter((e) => e.status !== "cancelled" && (e.start?.dateTime || e.start?.date))
    .map((e) => {
      const allDay = !e.start?.dateTime;
      const title = e.summary || "(busy)";
      return {
        id: `g-${e.id}`,
        title,
        start: allDay ? e.start!.date! : e.start!.dateTime!,
        end: allDay ? e.end?.date : e.end?.dateTime,
        allDay,
        location: e.location,
        area: guessArea(title),
        source: "google" as const,
        externalId: e.id,
      };
    });
  await mutate((db) => {
    db.events = [...db.events.filter((e) => e.source !== "google"), ...events];
  });
  return events.length;
}

export async function syncAll(): Promise<{ emails: number; events: number }> {
  if (g.__dmGoogleSyncing) return g.__dmGoogleSyncing as Promise<{ emails: number; events: number }>;
  const run = async () => {
    const s = await load();
    if (!s.tokens) throw new Error("Google is not connected.");
    try {
      const token = await accessToken(s);
      s.email ??= await accountEmail(token);
      const emails = await syncGmail(s, token);
      const events = await syncCalendar(token);
      s.lastSync = nowIso();
      s.lastError = undefined;
      await save(s);
      return { emails, events };
    } catch (err) {
      s.lastError = (err as Error).message;
      await save(s);
      throw err;
    }
  };
  g.__dmGoogleSyncing = run().finally(() => (g.__dmGoogleSyncing = undefined));
  return g.__dmGoogleSyncing as Promise<{ emails: number; events: number }>;
}

export async function isConnected() {
  return Boolean((await load()).tokens);
}
