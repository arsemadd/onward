"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, CalendarDays, Check, Loader2, Pencil, Plus, Timer, Trash2 } from "lucide-react";
import { RichEditor } from "./RichEditor";
import { CourseStatusPill } from "./status";
import { useDB } from "./StoreProvider";
import { Badge, Button, Empty, Input, Segmented } from "./ui";
import { normalizeDomain } from "@/lib/classify";
import { fmtDate, fmtMin, nowIso, uid } from "@/lib/dates";
import { isEmptyHtml, sanitizeHtml, toHtml } from "@/lib/notes";
import type { Course, NoteEntry } from "@/lib/types";

type Tab = "notebook" | "entries";

/** Saved rich HTML, rendered read-only. */
export function NoteHtml({ html, className }: { html: string; className?: string }) {
  return <div className={`dm-prose ${className ?? ""}`} dangerouslySetInnerHTML={{ __html: sanitizeHtml(html) }} />;
}

function useCourseSaver(courseId: string) {
  const { db, upsert } = useDB();
  const latest = useRef(db);
  useEffect(() => {
    latest.current = db;
  }, [db]);
  return (patch: (c: Course) => Partial<Course>) => {
    const c = latest.current.courses.find((x) => x.id === courseId);
    if (c) return upsert("courses", { ...c, ...patch(c), updatedAt: nowIso() });
  };
}

function Notebook({ course }: { course: Course }) {
  const save = useCourseSaver(course.id);
  const [state, setState] = useState<"saved" | "saving">("saved");
  const pending = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (pending.current === null) return;
    const html = pending.current;
    pending.current = null;
    await save(() => ({ notes: html }));
    setState("saved");
  };
  const flushRef = useRef(flush);
  useEffect(() => {
    flushRef.current = flush;
  });
  useEffect(() => () => void flushRef.current(), []);

  return (
    <div>
      <div className="mb-2 flex items-center justify-end gap-1.5 text-xs text-muted">
        {state === "saving" ? <><Loader2 size={12} className="animate-spin" /> Saving…</> : <><Check size={12} /> Saved</>}
      </div>
      <RichEditor
        value={toHtml(course.notes)}
        minHeight={460}
        autoFocus
        placeholder="Your notebook for this course — concepts, frameworks, screenshots, questions…"
        onChange={(html) => {
          pending.current = html;
          setState("saving");
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(flush, 700);
        }}
      />
    </div>
  );
}

function EntryEditor({ initial, onSave, onCancel }: { initial?: NoteEntry; onSave: (e: { date: string; html: string }) => Promise<void> | void; onCancel: () => void }) {
  const { today } = useDB();
  const [date, setDate] = useState(initial?.date ?? today);
  const [html, setHtml] = useState(initial?.html ?? "");
  return (
    <div className="space-y-3 rounded-3xl border border-accent/40 bg-surface p-4 shadow-card">
      <div className="flex items-center gap-2">
        <CalendarDays size={15} className="text-muted" />
        <Input type="date" className="h-8 w-40 py-0" value={date} onChange={(e) => setDate(e.target.value)} />
      </div>
      <RichEditor value={initial?.html ?? ""} onChange={setHtml} autoFocus minHeight={180} placeholder="What did you learn? Key ideas, examples, open questions…" />
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button variant="primary" disabled={isEmptyHtml(html)} onClick={() => onSave({ date, html })}>Save note</Button>
      </div>
    </div>
  );
}

function Entries({ course }: { course: Course }) {
  const save = useCourseSaver(course.id);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const entries = [...(course.noteEntries ?? [])].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="space-y-4">
      {adding ? (
        <EntryEditor
          onCancel={() => setAdding(false)}
          onSave={async ({ date, html }) => {
            await save((c) => ({ noteEntries: [...(c.noteEntries ?? []), { id: uid(), date, html, createdAt: nowIso() }] }));
            setAdding(false);
          }}
        />
      ) : (
        <Button variant="soft" onClick={() => setAdding(true)}><Plus size={14} /> New dated note</Button>
      )}

      {entries.length === 0 && !adding && <Empty>No dated notes yet. Notes you write when a focus session on this course ends land here automatically.</Empty>}

      {entries.map((e) =>
        editing === e.id ? (
          <EntryEditor
            key={e.id}
            initial={e}
            onCancel={() => setEditing(null)}
            onSave={async ({ date, html }) => {
              await save((c) => ({ noteEntries: (c.noteEntries ?? []).map((x) => (x.id === e.id ? { ...x, date, html, updatedAt: nowIso() } : x)) }));
              setEditing(null);
            }}
          />
        ) : (
          <article key={e.id} className="group rounded-3xl border border-line bg-surface p-5 shadow-card">
            <header className="mb-3 flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-ink">{fmtDate(e.date, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}</span>
              {e.minutes !== undefined && <Badge tone="accent"><Timer size={11} /> {fmtMin(e.minutes)} focus session</Badge>}
              <span className="ml-auto flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                <button aria-label="Edit note" onClick={() => setEditing(e.id)} className="rounded-lg p-1.5 text-muted hover:bg-sunken hover:text-ink"><Pencil size={14} /></button>
                <button aria-label="Delete note" onClick={() => confirm("Delete this note?") && save((c) => ({ noteEntries: (c.noteEntries ?? []).filter((x) => x.id !== e.id) }))} className="rounded-lg p-1.5 text-muted hover:bg-sunken hover:text-danger"><Trash2 size={14} /></button>
              </span>
            </header>
            <NoteHtml html={e.html} />
          </article>
        ),
      )}
    </div>
  );
}

/** Full-screen notebook for one course: a free-form notebook plus dated session notes. */
export function CourseNotebook({ courseId, initialTab = "notebook", onClose }: { courseId: string; initialTab?: Tab; onClose: () => void }) {
  const { db } = useDB();
  const [tab, setTab] = useState<Tab>(initialTab);
  const course = db.courses.find((c) => c.id === courseId);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !(e.target as HTMLElement).closest(".ProseMirror") && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (!course) return null;
  const count = course.noteEntries?.length ?? 0;

  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-bg animate-in">
      <div className="sticky top-0 z-10 border-b border-line bg-bg/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
          <Button variant="ghost" onClick={onClose}><ArrowLeft size={16} /> Learning</Button>
          <div className="min-w-0 flex-1">
            <div className="truncate font-semibold text-ink">{course.title}</div>
            <div className="flex items-center gap-2 text-xs text-muted">
              <CourseStatusPill status={course.status} />
              <span className="truncate">{(/^https?:/.test(course.provider) ? normalizeDomain(course.provider) : course.provider) || course.category} · {fmtMin(course.minutes)} learning · {course.progress}%</span>
            </div>
          </div>
          <Segmented value={tab} onChange={setTab} options={[{ value: "notebook", label: "Notebook" }, { value: "entries", label: `Dated notes${count ? ` (${count})` : ""}` }]} />
        </div>
      </div>
      <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
        {tab === "notebook" ? <Notebook course={course} /> : <Entries course={course} />}
      </div>
    </div>
  );
}
