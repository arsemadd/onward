import { nowIso, uid } from "./dates";
import type { AppStatus, Application } from "./types";

export function newApp(partial: Partial<Application>): Application {
  const now = nowIso();
  const status = partial.status ?? "saved";
  return { id: uid(), company: "", role: "", status, history: [{ status, at: now }], createdAt: now, updatedAt: now, ...partial };
}

export function withStatus(app: Application, status: AppStatus, today: string): Application {
  const now = nowIso();
  return {
    ...app,
    status,
    appliedDate: status !== "saved" && !app.appliedDate ? today : app.appliedDate,
    updatedAt: now,
    history: app.status === status ? app.history : [...app.history, { status, at: now }],
  };
}

/** ISO → value for <input type="datetime-local"> in the user's timezone. */
export function toLocalInput(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  const off = d.getTimezoneOffset() * 60_000;
  return new Date(d.getTime() - off).toISOString().slice(0, 16);
}
