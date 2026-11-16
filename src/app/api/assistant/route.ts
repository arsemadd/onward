import { connection } from "next/server";
import { aiContext, ruleBasedAnswer, SYSTEM_PROMPT } from "@/lib/assistant";
import { readDB } from "@/lib/server/store";

const API_KEY = process.env.AI_API_KEY ?? process.env.OPENAI_API_KEY;
const BASE_URL = process.env.AI_BASE_URL ?? "https://api.openai.com/v1";
const MODEL = process.env.AI_MODEL ?? "gpt-4.1-mini";

export async function GET() {
  await connection();
  return Response.json({ llm: Boolean(API_KEY), model: API_KEY ? MODEL : null });
}

export async function POST(request: Request) {
  const { question, today, history } = (await request.json()) as {
    question: string;
    today: string;
    history?: { role: "user" | "assistant"; content: string }[];
  };
  if (!question?.trim()) return Response.json({ error: "Ask a question" }, { status: 400 });

  const db = await readDB();
  const grounded = ruleBasedAnswer(db, today, question);
  if (!API_KEY) return Response.json({ answer: grounded, source: "rules" });

  try {
    const res = await fetch(`${BASE_URL}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${API_KEY}` },
      body: JSON.stringify({
        model: MODEL,
        temperature: 0.3,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "system", content: `Context JSON:\n${JSON.stringify(aiContext(db, today))}` },
          { role: "system", content: `Deterministic analysis already computed (trust these numbers):\n${grounded}` },
          ...(history ?? []).slice(-6),
          { role: "user", content: question },
        ],
      }),
    });
    if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
    const data = (await res.json()) as { choices: { message: { content: string } }[] };
    return Response.json({ answer: data.choices[0]?.message.content ?? grounded, source: "llm" });
  } catch (err) {
    return Response.json({ answer: grounded, source: "rules", warning: `AI model unavailable: ${(err as Error).message.slice(0, 200)}` });
  }
}
