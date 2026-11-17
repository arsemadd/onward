import { isSameOrigin } from "@/lib/server/http";

const API_KEY = process.env.AI_API_KEY ?? process.env.OPENAI_API_KEY;
const BASE_URL = process.env.AI_BASE_URL ?? "https://api.openai.com/v1";
const MODEL = process.env.AI_MODEL ?? "gpt-4.1-mini";

const CATEGORIES = ["opener", "behavioral", "role", "technical", "motivation", "closing"];

/**
 * Optional AI question ideas. Only the job post, company and role the user chose to send are
 * included — never notes, recordings or other personal data.
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return Response.json({ error: "Forbidden" }, { status: 403 });
  if (!API_KEY) return Response.json({ error: "No AI key configured. Add AI_API_KEY to .env.local to enable this." }, { status: 400 });
  const { company, role, jobPost, existing } = (await request.json()) as { company?: string; role?: string; jobPost?: string; existing?: string[] };
  if (!jobPost?.trim()) return Response.json({ error: "Add the job post first." }, { status: 400 });

  try {
    const res = await fetch(`${BASE_URL}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${API_KEY}` },
      body: JSON.stringify({
        model: MODEL,
        temperature: 0.5,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: `You are an experienced hiring manager. Given a job post, list the 10 most likely interview questions that are specific to this role and company. Avoid generic questions and avoid repeating the existing list. Reply as JSON: {"questions":[{"text":"…","category":"${CATEGORIES.join("|")}","why":"which part of the post this tests","tips":["short tip", "…"]}]}` },
          { role: "user", content: `Company: ${company || "unknown"}\nRole: ${role || "unknown"}\nAlready have:\n- ${(existing ?? []).slice(0, 40).join("\n- ")}\n\nJob post:\n${jobPost.slice(0, 12_000)}` },
        ],
      }),
      signal: AbortSignal.timeout(45_000),
    });
    if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 200)}`);
    const data = (await res.json()) as { choices: { message: { content: string } }[] };
    const parsed = JSON.parse(data.choices[0]?.message.content ?? "{}") as { questions?: { text?: string; category?: string; why?: string; tips?: string[] }[] };
    const questions = (parsed.questions ?? [])
      .filter((q) => q.text?.trim())
      .map((q) => ({ text: q.text!.trim(), category: CATEGORIES.includes(q.category ?? "") ? q.category : "role", why: q.why?.slice(0, 300), tips: (q.tips ?? []).slice(0, 4).map((t) => String(t).slice(0, 200)) }));
    return Response.json({ questions, model: MODEL });
  } catch (err) {
    return Response.json({ error: `AI unavailable: ${(err as Error).message}` }, { status: 502 });
  }
}
