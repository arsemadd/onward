import "server-only";
import { promises as fs } from "fs";
import path from "path";
import { emptyDB, seedDB } from "../seed";
import type { DB } from "../types";
import { cloudEnabled, getDoc, putDoc } from "./cloud";

/**
 * Single-user store: a JSON file on this PC, or one Supabase row when deployed
 * (SUPABASE_URL is set). Every read/write goes through this module.
 */
export const DATA_DIR = path.join(process.cwd(), "data");
const FILE = process.env.DAYMARK_DATA_FILE ?? process.env.LIFE_OS_DATA_FILE ?? path.join(DATA_DIR, "daymark.json");
const LEGACY_FILE = path.join(DATA_DIR, "life-os.json");

const g = globalThis as unknown as { __daymarkCache?: DB; __daymarkQueue?: Promise<unknown> };

async function readRaw(): Promise<string> {
  try {
    return await fs.readFile(/*turbopackIgnore: true*/ FILE, "utf8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT" || FILE === LEGACY_FILE) throw err;
    return await fs.readFile(/*turbopackIgnore: true*/ LEGACY_FILE, "utf8");
  }
}

function normalize(raw: Partial<DB>): DB {
  const base = emptyDB();
  return {
    ...base,
    ...raw,
    workProjects: raw.workProjects ?? [],
    timeEntries: raw.timeEntries ?? [],
    workInvoices: raw.workInvoices ?? [],
    settings: {
      ...base.settings,
      ...raw.settings,
      domainCategories: { ...base.settings.domainCategories, ...raw.settings?.domainCategories },
    },
  };
}

async function write(db: DB) {
  await fs.mkdir(/*turbopackIgnore: true*/ path.dirname(FILE), { recursive: true });
  const tmp = `${FILE}.tmp`;
  const json = JSON.stringify(db, null, 2);
  await fs.writeFile(/*turbopackIgnore: true*/ tmp, json, "utf8");
  try {
    await fs.rename(/*turbopackIgnore: true*/ tmp, FILE);
  } catch {
    await fs.writeFile(/*turbopackIgnore: true*/ FILE, json, "utf8");
  }
}

/* Serverless instances don't share memory, so in cloud mode every request reads the
   latest copy and writes are retried if another instance saved first. */
async function cloudRead(): Promise<{ db: DB; version: number | null }> {
  const doc = await getDoc<Partial<DB>>("db");
  return doc ? { db: normalize(doc.data), version: doc.version } : { db: emptyDB(), version: null };
}

async function cloudMutate<R>(fn: (db: DB) => R): Promise<R> {
  for (let attempt = 0; attempt < 6; attempt++) {
    const { db, version } = await cloudRead();
    const result = fn(db);
    if (await putDoc("db", db, version)) return result;
    await new Promise((r) => setTimeout(r, 40 + Math.random() * 120 * (attempt + 1)));
  }
  throw new Error("Couldn't save: too many simultaneous changes. Try again.");
}

export async function readDB(): Promise<DB> {
  if (cloudEnabled) return (await cloudRead()).db;
  if (g.__daymarkCache) return g.__daymarkCache;
  try {
    g.__daymarkCache = normalize(JSON.parse(await readRaw()));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
    g.__daymarkCache = seedDB();
    await write(g.__daymarkCache);
  }
  return g.__daymarkCache;
}

export function mutate<R>(fn: (db: DB) => R): Promise<R> {
  if (cloudEnabled) return cloudMutate(fn);
  const run = async () => {
    const db = await readDB();
    const result = fn(db);
    await write(db);
    return result;
  };
  const next = (g.__daymarkQueue ?? Promise.resolve()).then(run, run);
  g.__daymarkQueue = next.catch(() => undefined);
  return next;
}

export async function replaceDB(data: Partial<DB>): Promise<DB> {
  return mutate((db) => {
    const fresh = normalize(data);
    Object.assign(db, fresh);
    return db;
  });
}

export const dataFilePath = FILE;
