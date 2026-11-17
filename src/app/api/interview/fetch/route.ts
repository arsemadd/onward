import { lookup } from "dns/promises";
import { isIP } from "net";
import { isSameOrigin } from "@/lib/server/http";

const MAX_BYTES = 3 * 1024 * 1024;

function isPrivate(ip: string): boolean {
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase();
    if (v.startsWith("::ffff:")) return isPrivate(v.slice(7));
    return v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80");
  }
  const [a, b] = ip.split(".").map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

const decode = (s: string) =>
  s
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;|&rsquo;|&lsquo;/g, "'")
    .replace(/&ldquo;|&rdquo;/g, '"')
    .replace(/&mdash;/g, "—")
    .replace(/&ndash;/g, "–")
    .replace(/&bull;/g, "•")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));

function htmlToText(html: string): string {
  return decode(
    html
      .replace(/<(script|style|noscript|svg|nav|footer|header)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<li[^>]*>/gi, "\n• ")
      .replace(/<\/(p|div|section|h[1-6]|li|ul|ol|tr|article)>|<br\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/[ \t\u00a0]+/g, " ")
    .replace(/\n\s*\n\s*\n+/g, "\n\n")
    .split("\n")
    .map((l) => l.trim())
    .join("\n")
    .trim();
}

type JsonLd = { "@type"?: string | string[]; title?: string; description?: string; hiringOrganization?: { name?: string }; "@graph"?: JsonLd[] };

function findJobPosting(html: string): { title?: string; company?: string; text: string } | null {
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const data = JSON.parse(m[1]) as JsonLd | JsonLd[];
      const nodes = (Array.isArray(data) ? data : [data]).flatMap((d) => [d, ...(d["@graph"] ?? [])]);
      const job = nodes.find((n) => (Array.isArray(n["@type"]) ? n["@type"].includes("JobPosting") : n["@type"] === "JobPosting"));
      if (job?.description) return { title: job.title, company: job.hiringOrganization?.name, text: htmlToText(decode(job.description)) };
    } catch {
      /* ignore malformed JSON-LD */
    }
  }
  return null;
}

/** Fetches a public job posting so it can be analysed locally. Private and loopback addresses are refused. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return Response.json({ error: "Forbidden" }, { status: 403 });
  const { url } = (await request.json()) as { url?: string };
  let target: URL;
  try {
    target = new URL(String(url ?? ""));
  } catch {
    return Response.json({ error: "That doesn't look like a link." }, { status: 400 });
  }
  if (!["http:", "https:"].includes(target.protocol)) return Response.json({ error: "Only http and https links are supported." }, { status: 400 });

  let current = target;
  let res: Response | null = null;
  for (let hop = 0; hop < 4; hop++) {
    const addrs = await lookup(current.hostname, { all: true }).catch(() => []);
    if (!addrs.length || addrs.some((a) => isPrivate(a.address))) return Response.json({ error: "That address can't be fetched." }, { status: 400 });
    res = await fetch(current, { redirect: "manual", signal: AbortSignal.timeout(12_000), headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Daymark/1.0", Accept: "text/html,application/xhtml+xml" } }).catch(() => null);
    if (!res) return Response.json({ error: "Couldn't reach that page." }, { status: 502 });
    const loc = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && loc) {
      current = new URL(loc, current);
      continue;
    }
    break;
  }
  if (!res || !res.ok) return Response.json({ error: `The page answered ${res?.status ?? "nothing"}. Some sites (like LinkedIn) need you to be signed in — copy the text instead.` }, { status: 502 });

  const reader = res.body?.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_BYTES) {
      await reader.cancel();
      break;
    }
    chunks.push(value);
  }
  const html = new TextDecoder().decode(Buffer.concat(chunks));
  const job = findJobPosting(html);
  const pageTitle = decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").trim();
  const ogSite = html.match(/<meta[^>]+property=["']og:site_name["'][^>]+content=["']([^"']+)/i)?.[1];
  const text = job?.text || htmlToText(html.match(/<main[\s\S]*?<\/main>/i)?.[0] ?? html.match(/<body[\s\S]*<\/body>/i)?.[0] ?? html);
  if (text.length < 200) return Response.json({ error: "Couldn't find the job description on that page. Paste the text instead." }, { status: 422 });
  return Response.json({ title: job?.title ?? pageTitle.split(/[|–—-]/)[0]?.trim(), company: job?.company ?? (ogSite ? decode(ogSite) : undefined), text: text.slice(0, 20_000) });
}
