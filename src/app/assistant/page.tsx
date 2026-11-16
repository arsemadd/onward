"use client";

import { useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";
import { useDB } from "@/components/StoreProvider";
import { Badge, Button, Card, Input, PageHeader, cx } from "@/components/ui";

const SUGGESTIONS = [
  "What should I focus on today?",
  "Am I on track with my monthly goals?",
  "Why am I not progressing with job applications?",
  "Which skills should I prioritize?",
  "How much time did I spend productively this week?",
  "What should I stop doing?",
  "Am I balancing my personal life and career?",
  "What is the most important thing I can do tomorrow?",
];

interface Msg {
  role: "user" | "assistant";
  content: string;
  source?: string;
}

export default function AssistantPage() {
  const { today } = useDB();
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [llm, setLlm] = useState<{ llm: boolean; model: string | null } | null>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/assistant").then((r) => r.json()).then(setLlm).catch(() => setLlm({ llm: false, model: null }));
  }, []);
  useEffect(() => end.current?.scrollIntoView({ behavior: "smooth" }), [messages]);

  async function ask(question: string) {
    if (!question.trim() || busy) return;
    const history = messages.map(({ role, content }) => ({ role, content }));
    setMessages((m) => [...m, { role: "user", content: question }]);
    setInput("");
    setBusy(true);
    try {
      const res = await fetch("/api/assistant", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question, today, history }) });
      const data = await res.json();
      setMessages((m) => [...m, { role: "assistant", content: data.answer ?? data.error, source: data.warning ? `rules · ${data.warning}` : data.source }]);
    } catch (e) {
      setMessages((m) => [...m, { role: "assistant", content: `Couldn't reach the assistant: ${(e as Error).message}` }]);
    }
    setBusy(false);
  }

  return (
    <>
      <PageHeader
        title="Assistant"
        subtitle="Planner, analyst, goal evaluator, learning advisor and accountability partner — grounded in your own data."
        actions={llm && <Badge tone={llm.llm ? "success" : "neutral"}>{llm.llm ? `AI model: ${llm.model}` : "Rule-based (add AI_API_KEY for an LLM)"}</Badge>}
      />
      <Card className="flex min-h-[60vh] flex-col">
        <div className="flex-1 space-y-4 overflow-y-auto">
          {messages.length === 0 && (
            <div className="grid gap-2 sm:grid-cols-2">
              {SUGGESTIONS.map((s) => (
                <button key={s} onClick={() => ask(s)} className="rounded-xl border border-line p-3 text-left text-sm text-ink-2 hover:border-accent hover:bg-accent-soft/40">{s}</button>
              ))}
            </div>
          )}
          {messages.map((m, i) => (
            <div key={i} className={cx("flex", m.role === "user" ? "justify-end" : "justify-start")}>
              <div className={cx("max-w-[80%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm", m.role === "user" ? "bg-accent text-white" : "bg-sunken text-ink")}>
                {m.content}
                {m.source && <div className="mt-1 text-[10px] opacity-50">{m.source}</div>}
              </div>
            </div>
          ))}
          {busy && <div className="text-sm text-muted">Thinking…</div>}
          <div ref={end} />
        </div>
        <form onSubmit={(e) => (e.preventDefault(), ask(input))} className="mt-4 flex gap-2">
          <Input placeholder="Ask about your goals, time, career or balance…" value={input} onChange={(e) => setInput(e.target.value)} />
          <Button variant="primary" type="submit" disabled={busy}><Send size={14} /></Button>
        </form>
      </Card>
    </>
  );
}
