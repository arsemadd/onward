import "server-only";
import { randomBytes } from "crypto";
import { promises as fs } from "fs";
import path from "path";

const KEY_FILE = path.join(process.cwd(), "data", ".secret");
let cached: Buffer | undefined;

/**
 * 32-byte key for encrypting Google tokens and signing the login cookie.
 * Deployed: DAYMARK_SECRET (base64). Local: generated once into data/.secret.
 */
export async function secretKey(): Promise<Buffer> {
  if (cached) return cached;
  const env = process.env.DAYMARK_SECRET;
  if (env) {
    const k = Buffer.from(env, "base64");
    if (k.length < 32) throw new Error("DAYMARK_SECRET must be at least 32 bytes, base64-encoded.");
    return (cached = k.subarray(0, 32));
  }
  if (process.env.VERCEL) throw new Error("DAYMARK_SECRET is not set in Vercel's environment variables.");
  try {
    cached = Buffer.from(await fs.readFile(/*turbopackIgnore: true*/ KEY_FILE, "utf8"), "base64");
  } catch {
    cached = randomBytes(32);
    await fs.mkdir(/*turbopackIgnore: true*/ path.dirname(KEY_FILE), { recursive: true });
    await fs.writeFile(/*turbopackIgnore: true*/ KEY_FILE, cached.toString("base64"), { mode: 0o600 });
  }
  return cached;
}
