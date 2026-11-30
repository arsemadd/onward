// Copies this PC's Daymark data (data/daymark.json + data/uploads) into Supabase.
//
//   node scripts/migrate-to-cloud.mjs            first run (refuses to overwrite live data)
//   node scripts/migrate-to-cloud.mjs --force    replace live data with this PC's copy
//
// Reads SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from .env.cloud (git-ignored) or the environment.
// Local files are only read, never changed or deleted.

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const DATA = path.join(ROOT, "data");
const force = process.argv.includes("--force");

for (const file of [".env.cloud", ".env.local"]) {
  const p = path.join(ROOT, file);
  if (!existsSync(p)) continue;
  for (const line of readFileSync(p, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
  }
}

const URL_ = process.env.SUPABASE_URL?.replace(/\/$/, "");
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY;
const BUCKET = process.env.SUPABASE_BUCKET ?? "daymark-uploads";
if (!URL_ || !KEY) {
  console.error("Missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY. Put them in .env.cloud in the project folder.");
  process.exit(1);
}
const H = (extra = {}) => ({ apikey: KEY, Authorization: `Bearer ${KEY}`, ...extra });

const MIME = { png: "image/png", jpg: "image/jpeg", gif: "image/gif", webp: "image/webp", webm: "video/webm", mp4: "video/mp4", mov: "video/quicktime", weba: "audio/webm", ogg: "audio/ogg", mp3: "audio/mpeg", m4a: "audio/mp4", wav: "audio/wav", pdf: "application/pdf", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", doc: "application/msword" };

async function req(url, init, what) {
  const res = await fetch(url, init);
  if (!res.ok) throw new Error(`${what} failed (${res.status}): ${(await res.text()).slice(0, 300)}`);
  return res;
}

async function getDoc(key) {
  const res = await fetch(`${URL_}/rest/v1/daymark_kv?key=eq.${key}&select=data,version`, { headers: H() });
  if (res.status === 404 || (res.status === 400 && /daymark_kv/.test(await res.clone().text()))) {
    throw new Error("The daymark_kv table doesn't exist yet. Run supabase/schema.sql in Supabase → SQL Editor first.");
  }
  if (!res.ok) throw new Error(`Reading ${key} failed (${res.status}): ${(await res.text()).slice(0, 300)}`);
  return (await res.json())[0] ?? null;
}

async function putDoc(key, data, existing) {
  const body = JSON.stringify({ key, data, version: (existing?.version ?? 0) + 1, updated_at: new Date().toISOString() });
  if (existing) await req(`${URL_}/rest/v1/daymark_kv?key=eq.${key}`, { method: "PATCH", headers: H({ "Content-Type": "application/json" }), body }, `Saving ${key}`);
  else await req(`${URL_}/rest/v1/daymark_kv`, { method: "POST", headers: H({ "Content-Type": "application/json" }), body }, `Creating ${key}`);
}

const counts = (db) => Object.fromEntries(Object.entries(db).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, v.length]));

async function main() {
  console.log(`Supabase: ${URL_}`);
  const dbFile = path.join(DATA, "daymark.json");
  if (!existsSync(dbFile)) throw new Error(`No local data at ${dbFile}`);
  const local = JSON.parse(readFileSync(dbFile, "utf8"));
  const localCounts = counts(local);

  const live = await getDoc("db");
  if (live && !force) {
    const liveTotal = Object.values(counts(live.data)).reduce((a, b) => a + b, 0);
    if (liveTotal > 0) {
      console.log("\nThe live site already has data:", counts(live.data));
      console.log("Nothing was changed. Re-run with --force to replace it with this PC's copy.");
      return;
    }
  }

  // Files first, so notes never point at an image that isn't uploaded yet.
  const dir = path.join(DATA, "uploads");
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => /^[0-9a-f-]{36}\.\w+$/.test(f)) : [];
  let bytes = 0;
  for (const [i, name] of files.entries()) {
    const full = path.join(dir, name);
    const type = MIME[name.split(".").pop()] ?? "application/octet-stream";
    await req(`${URL_}/storage/v1/object/${BUCKET}/${name}`, { method: "POST", headers: H({ "Content-Type": type, "x-upsert": "true" }), body: readFileSync(full) }, `Uploading ${name}`);
    bytes += statSync(full).size;
    process.stdout.write(`\rUploaded ${i + 1}/${files.length} files`);
  }
  if (files.length) console.log(` (${(bytes / 1024 / 1024).toFixed(1)} MB)`);

  await putDoc("db", local, live);

  // Keep which Gmail messages were already processed so nothing is imported twice.
  // Tokens are not copied: the live site uses its own Google client, so reconnect there.
  const gFile = path.join(DATA, "google.json");
  if (existsSync(gFile)) {
    const g = JSON.parse(readFileSync(gFile, "utf8"));
    const liveG = await getDoc("google");
    await putDoc("google", { ...(liveG?.data ?? {}), processed: g.processed ?? [], log: g.log ?? [] }, liveG);
  }

  // Verify
  const check = await getDoc("db");
  const liveCounts = counts(check.data);
  const mismatched = Object.keys(localCounts).filter((k) => localCounts[k] !== liveCounts[k]);
  const listed = await (await req(`${URL_}/storage/v1/object/list/${BUCKET}`, { method: "POST", headers: H({ "Content-Type": "application/json" }), body: JSON.stringify({ prefix: "", limit: 10000 }) }, "Listing files")).json();
  const missing = files.filter((f) => !listed.some((o) => o.name === f));

  console.log("\nCopied to the live database:");
  for (const [k, n] of Object.entries(localCounts)) if (n) console.log(`  ${k.padEnd(16)} ${n}${liveCounts[k] === n ? "" : `  ✗ live has ${liveCounts[k]}`}`);
  console.log(`  files            ${files.length - missing.length}/${files.length} in storage`);
  if (mismatched.length || missing.length) {
    console.error("\nVerification FAILED — re-run the script.");
    process.exit(1);
  }
  console.log("\nVerified: the live copy matches this PC.");
}

main().catch((err) => {
  console.error(`\n${err.message}`);
  process.exit(1);
});
