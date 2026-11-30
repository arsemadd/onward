import "server-only";

/**
 * Supabase adapter used when Daymark is deployed. Talks to PostgREST and Storage over HTTP
 * with the service key, so nothing here is reachable from the browser.
 */
function projectUrl(raw?: string) {
  if (!raw) return "";
  // People often paste the Data API path; we only want the project host.
  return raw.trim().replace(/\/+$/, "").replace(/\/rest\/v1$/i, "");
}

const URL_ = projectUrl(process.env.SUPABASE_URL);
const KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY ?? "").trim();
export const BUCKET = process.env.SUPABASE_BUCKET ?? "daymark-uploads";
const TABLE = "daymark_kv";

export const cloudEnabled = Boolean(URL_ && KEY);
export const supabaseUrl = URL_;

function headers(extra: Record<string, string> = {}) {
  return { apikey: KEY, Authorization: `Bearer ${KEY}`, "User-Agent": "DaymarkServer/1.0", ...extra };
}

async function failure(res: Response, what: string): Promise<never> {
  const body = await res.text().catch(() => "");
  if (res.status === 404 && /PGRST125|Invalid path/i.test(body)) {
    throw new Error(`Supabase URL is wrong. In Vercel set SUPABASE_URL to https://YOUR-PROJECT.supabase.co (no /rest/v1 at the end).`);
  }
  if (res.status === 401 || res.status === 403) {
    throw new Error(`Supabase key was rejected. In Vercel use the secret key (sb_secret_… or legacy service_role), not the publishable key.`);
  }
  throw new Error(`Supabase ${what} failed (${res.status}): ${body.slice(0, 300)}`);
}

/* ---------- key/value documents (the DB and Google state) ---------- */

export interface Doc<T> {
  data: T;
  version: number;
}

export async function getDoc<T>(key: string): Promise<Doc<T> | null> {
  const res = await fetch(`${URL_}/rest/v1/${TABLE}?key=eq.${encodeURIComponent(key)}&select=data,version`, { headers: headers(), cache: "no-store" });
  if (!res.ok) await failure(res, `read ${key}`);
  const rows = (await res.json()) as Doc<T>[];
  return rows[0] ?? null;
}

/** Writes only if nobody else saved since `version` was read; returns false on a conflict. */
export async function putDoc<T>(key: string, data: T, version: number | null): Promise<boolean> {
  const body = JSON.stringify({ key, data, version: (version ?? 0) + 1, updated_at: new Date().toISOString() });
  const res =
    version === null
      ? await fetch(`${URL_}/rest/v1/${TABLE}`, { method: "POST", headers: headers({ "Content-Type": "application/json", Prefer: "return=minimal" }), body })
      : await fetch(`${URL_}/rest/v1/${TABLE}?key=eq.${encodeURIComponent(key)}&version=eq.${version}`, {
          method: "PATCH",
          headers: headers({ "Content-Type": "application/json", Prefer: "return=representation" }),
          body,
        });
  if (version === null) {
    if (res.status === 409) return false;
    if (!res.ok) await failure(res, `create ${key}`);
    return true;
  }
  if (!res.ok) await failure(res, `save ${key}`);
  return ((await res.json()) as unknown[]).length > 0;
}

/* ---------- file storage ---------- */

const objectPath = (name: string) => `${BUCKET}/${encodeURIComponent(name)}`;

export async function putObject(name: string, bytes: Uint8Array, contentType: string) {
  const res = await fetch(`${URL_}/storage/v1/object/${objectPath(name)}`, {
    method: "POST",
    headers: headers({ "Content-Type": contentType, "x-upsert": "true", "cache-control": "31536000" }),
    body: bytes as BodyInit,
  });
  if (!res.ok) await failure(res, "upload");
}

/** A one-off URL the browser can PUT a large file to directly, bypassing Vercel's 4.5 MB body limit. */
export async function signedUploadUrl(name: string): Promise<string> {
  const res = await fetch(`${URL_}/storage/v1/object/upload/sign/${objectPath(name)}`, { method: "POST", headers: headers() });
  if (!res.ok) await failure(res, "sign upload");
  const { url } = (await res.json()) as { url: string };
  return `${URL_}/storage/v1${url}`;
}

/** Short-lived link to a private file; `download` makes the browser save it under that name. */
export async function signedReadUrl(name: string, download?: string): Promise<string | null> {
  const res = await fetch(`${URL_}/storage/v1/object/sign/${objectPath(name)}`, {
    method: "POST",
    headers: headers({ "Content-Type": "application/json" }),
    body: JSON.stringify({ expiresIn: 3600 }),
  });
  if (res.status === 400 || res.status === 404) return null;
  if (!res.ok) await failure(res, "sign download");
  const { signedURL } = (await res.json()) as { signedURL: string };
  const url = `${URL_}/storage/v1${signedURL}`;
  return download === undefined ? url : `${url}&download=${encodeURIComponent(download)}`;
}
