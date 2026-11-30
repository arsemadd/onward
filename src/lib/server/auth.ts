import "server-only";
import { createHmac, timingSafeEqual } from "crypto";
import { secretKey } from "./secret";

/**
 * Login for the deployed site. Turned on by DAYMARK_ALLOWED_EMAIL: only that Google
 * account can sign in. The local app (no env var) stays open to this PC only.
 */
export const allowedEmails = (process.env.DAYMARK_ALLOWED_EMAIL ?? "")
  .split(",")
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);
export const authEnabled = allowedEmails.length > 0;

export const SESSION_COOKIE = "dm_session";
export const OAUTH_COOKIE = "dm_oauth";
export const SESSION_DAYS = 30;

async function sign(payload: string) {
  return createHmac("sha256", await secretKey()).update(payload).digest("base64url");
}

/** `base64url(json).signature` */
export async function seal(data: object): Promise<string> {
  const payload = Buffer.from(JSON.stringify(data)).toString("base64url");
  return `${payload}.${await sign(payload)}`;
}

export async function unseal<T extends { exp: number }>(token: string | undefined): Promise<T | null> {
  if (!token) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const expected = Buffer.from(await sign(payload));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as T;
    return data.exp > Date.now() ? data : null;
  } catch {
    return null;
  }
}

export async function sessionEmail(cookie: string | undefined): Promise<string | null> {
  const s = await unseal<{ email: string; exp: number }>(cookie);
  return s && allowedEmails.includes(s.email.toLowerCase()) ? s.email : null;
}

/** Bearer token the browser extension sends instead of a cookie. */
export function extensionTokenOk(header: string | null) {
  const token = process.env.DAYMARK_EXTENSION_TOKEN;
  const given = header?.match(/^Bearer (.+)$/)?.[1];
  if (!token || !given || token.length < 24) return false;
  const a = Buffer.from(token);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}

export const cookieSecure = () => process.env.NODE_ENV === "production" && Boolean(process.env.VERCEL);
