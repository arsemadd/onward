import { connection } from "next/server";
import { categorizeDomain, normalizeDomain } from "@/lib/classify";
import { json, preflight } from "@/lib/server/http";
import { mutate, readDB } from "@/lib/server/store";
import type { Activity } from "@/lib/types";

const RETENTION_DAYS = 90;
const MERGE_GAP_MS = 90_000;

interface IncomingSegment {
  domain: string;
  title?: string;
  start: string;
  end: string;
}

export const OPTIONS = preflight;

export async function GET() {
  await connection();
  const db = await readDB();
  return json({ ok: true, segments: db.activity.length });
}

/** Receives batched browsing segments from the Chrome extension. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { segments?: IncomingSegment[] } | null;
  const segments = (body?.segments ?? []).filter(
    (s) => s && s.domain && !Number.isNaN(Date.parse(s.start)) && !Number.isNaN(Date.parse(s.end)),
  );
  if (!segments.length) return json({ ok: true, stored: 0 });

  const stored = await mutate((db) => {
    const map = db.settings.domainCategories;
    const cutoff = Date.now() - RETENTION_DAYS * 86_400_000;
    db.activity = db.activity.filter((a) => Date.parse(a.end) >= cutoff);

    let count = 0;
    for (const seg of segments.sort((a, b) => a.start.localeCompare(b.start))) {
      const seconds = Math.round((Date.parse(seg.end) - Date.parse(seg.start)) / 1000);
      if (seconds < 3 || seconds > 6 * 3600) continue;
      const domain = normalizeDomain(seg.domain);
      const last = db.activity[db.activity.length - 1];
      if (last && last.domain === domain && Date.parse(seg.start) - Date.parse(last.end) <= MERGE_GAP_MS) {
        last.end = seg.end > last.end ? seg.end : last.end;
        last.seconds += seconds;
      } else {
        const entry: Activity = {
          id: crypto.randomUUID(),
          domain,
          title: db.settings.storePageTitles ? seg.title?.slice(0, 200) : undefined,
          start: seg.start,
          end: seg.end,
          seconds,
          category: categorizeDomain(domain, map),
        };
        db.activity.push(entry);
      }
      count++;
    }
    return count;
  });
  return json({ ok: true, stored });
}
