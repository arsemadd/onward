import { guessArea, guessKind, normalizeDomain, parseJobTitle } from "@/lib/classify";
import { json, preflight } from "@/lib/server/http";
import { mutate } from "@/lib/server/store";
import type { Application, Course, Task } from "@/lib/types";

export const OPTIONS = preflight;

interface CaptureBody {
  kind: "job" | "course" | "task";
  url: string;
  title: string;
  selection?: string;
  role?: string;
  company?: string;
}

/** One-click capture from the browser extension. Creates a record that is editable in the app. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as CaptureBody | null;
  if (!body?.url || !body.kind) return json({ error: "url and kind are required" }, 400);

  const now = new Date().toISOString();
  const source = normalizeDomain(body.url);
  const notes = body.selection?.trim().slice(0, 4000) || undefined;

  const created = await mutate((db) => {
    if (body.kind === "job") {
      const existing = db.applications.find((a) => a.url === body.url);
      if (existing) return { type: "application", id: existing.id, duplicate: true, label: `${existing.role} · ${existing.company}` };
      const parsed = parseJobTitle(body.title ?? "", body.url);
      const role = body.role?.trim() || parsed.role;
      const company = body.company?.trim() || parsed.company;
      const app: Application = {
        id: crypto.randomUUID(),
        company: company || "Unknown company",
        role: role || body.title || "Untitled role",
        url: body.url,
        source,
        status: "saved",
        notes,
        history: [{ status: "saved", at: now }],
        createdAt: now,
        updatedAt: now,
      };
      db.applications.push(app);
      return { type: "application", id: app.id, label: `${app.role} · ${app.company}` };
    }
    if (body.kind === "course") {
      const existing = db.courses.find((c) => c.url === body.url);
      if (existing) return { type: "course", id: existing.id, duplicate: true, label: existing.title };
      const course: Course = {
        id: crypto.randomUUID(),
        title: body.title || body.url,
        provider: source,
        category: /ai|llm|agent|gpt|mcp/i.test(body.title) ? "AI" : "Other",
        url: body.url,
        progress: 0,
        minutes: 0,
        practiceMinutes: 0,
        notes: notes ?? "",
        takeaways: "",
        skills: [],
        outputs: [],
        assignmentsDone: 0,
        assignmentsTotal: 0,
        status: "planned",
        createdAt: now,
        updatedAt: now,
      };
      db.courses.push(course);
      return { type: "course", id: course.id, label: course.title };
    }
    const task: Task = {
      id: crypto.randomUUID(),
      title: `Review: ${body.title || body.url}`.slice(0, 200),
      area: guessArea(body.title ?? ""),
      kind: guessKind(body.title ?? ""),
      priority: 2,
      status: "todo",
      deferrals: 0,
      createdAt: now,
      source: body.url,
    };
    db.tasks.push(task);
    return { type: "task", id: task.id, label: task.title };
  });

  return json({ ok: true, ...created });
}
