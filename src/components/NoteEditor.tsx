"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, Folder, LoaderCircle, Pin, PinOff, Tag, Trash2, X } from "lucide-react";
import { RichEditor } from "./RichEditor";
import { useDB } from "./StoreProvider";
import { Button, cx } from "./ui";
import { nowIso } from "@/lib/dates";
import { NOTE_ICONS, allTopics } from "@/lib/noteBook";
import { isEmptyHtml } from "@/lib/notes";
import type { Note } from "@/lib/types";

function IconPicker({ value, onChange }: { value?: string; onChange: (icon: string | undefined) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen(!open)} title="Choose an icon" className="grid h-14 w-14 place-items-center rounded-2xl border border-dashed border-line text-3xl transition-colors hover:border-accent hover:bg-surface-2">
        {value ?? <span className="text-base text-faint">Icon</span>}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute left-0 top-16 z-50 w-72 rounded-2xl border border-line bg-surface p-2 shadow-xl animate-in">
            <div className="grid grid-cols-8 gap-0.5">
              {NOTE_ICONS.map((i) => (
                <button key={i} type="button" onClick={() => { onChange(i); setOpen(false); }} className={cx("grid h-8 w-8 place-items-center rounded-lg text-lg hover:bg-sunken", value === i && "bg-accent-soft")}>{i}</button>
              ))}
            </div>
            {value && <button type="button" onClick={() => { onChange(undefined); setOpen(false); }} className="mt-1 w-full rounded-lg py-1.5 text-xs text-muted hover:bg-sunken">Remove icon</button>}
          </div>
        </>
      )}
    </div>
  );
}

function TagInput({ tags, onChange }: { tags: string[]; onChange: (tags: string[]) => void }) {
  const [draft, setDraft] = useState("");
  const add = () => {
    const t = draft.trim().replace(/^#/, "").toLowerCase();
    if (t && !tags.includes(t)) onChange([...tags, t]);
    setDraft("");
  };
  return (
    <div className="flex min-h-9 flex-1 flex-wrap items-center gap-1 rounded-xl border border-line bg-surface px-2 py-1 focus-within:border-accent/60">
      <Tag size={13} className="text-faint" />
      {tags.map((t) => (
        <span key={t} className="inline-flex items-center gap-1 rounded-full bg-sunken px-2 py-0.5 text-xs text-ink-2">
          #{t}
          <button type="button" aria-label={`Remove ${t}`} onClick={() => onChange(tags.filter((x) => x !== t))} className="text-faint hover:text-danger"><X size={11} /></button>
        </span>
      ))}
      <input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(); }
          if (e.key === "Backspace" && !draft && tags.length) onChange(tags.slice(0, -1));
        }}
        onBlur={add}
        placeholder={tags.length ? "" : "Add tags…"}
        className="min-w-20 flex-1 bg-transparent text-sm outline-none placeholder:text-faint"
      />
    </div>
  );
}

/** Full-screen note editor with autosave. A new note is only stored once it has content. */
export function NoteEditor({ note: initial, onClose }: { note: Note; onClose: () => void }) {
  const { db, upsert, remove } = useDB();
  const [note, setNote] = useState(initial);
  const [state, setState] = useState<"saved" | "saving" | "new">(db.notes.some((n) => n.id === initial.id) ? "saved" : "new");
  const latest = useRef(note);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirty = useRef(false);
  const topics = allTopics(db);

  const flush = async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (!dirty.current) return;
    dirty.current = false;
    const n = latest.current;
    if (!n.title.trim() && isEmptyHtml(n.html)) return;
    await upsert("notes", n);
    setState("saved");
  };
  const flushRef = useRef(flush);
  useEffect(() => {
    flushRef.current = flush;
  });
  useEffect(() => () => void flushRef.current(), []);

  const update = (patch: Partial<Note>, immediate = false) => {
    const next = { ...latest.current, ...patch, updatedAt: nowIso() };
    latest.current = next;
    setNote(next);
    dirty.current = true;
    setState("saving");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flushRef.current(), immediate ? 0 : 600);
  };

  const close = async () => {
    await flush();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-bg animate-in" onKeyDown={(e) => e.key === "Escape" && void close()}>
      <div className="sticky top-0 z-10 border-b border-line bg-bg/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center gap-2 px-4 py-3 sm:px-6">
          <Button variant="ghost" onClick={() => void close()}><ArrowLeft size={15} /> Notes</Button>
          <span className="ml-auto flex items-center gap-1.5 text-xs text-muted">
            {state === "saving" ? <><LoaderCircle size={12} className="animate-spin" /> Saving…</> : state === "new" ? "Not saved yet — start typing" : <><Check size={12} /> Saved</>}
          </span>
          <Button variant="ghost" onClick={() => update({ pinned: !note.pinned }, true)} title={note.pinned ? "Unpin" : "Pin to top"}>{note.pinned ? <PinOff size={15} /> : <Pin size={15} />}</Button>
          {state !== "new" && (
            <Button variant="ghost" className="text-danger" title="Delete note" onClick={() => { if (confirm("Delete this note?")) { dirty.current = false; void remove("notes", note.id); onClose(); } }}><Trash2 size={15} /></Button>
          )}
        </div>
      </div>

      <div className="mx-auto max-w-4xl px-4 pb-24 pt-8 sm:px-6">
        <div className="flex items-start gap-4">
          <IconPicker value={note.icon} onChange={(icon) => update({ icon }, true)} />
          <textarea
            autoFocus={!note.title}
            rows={1}
            value={note.title}
            onChange={(e) => update({ title: e.target.value.replace(/\n/g, " ") })}
            placeholder="Untitled note"
            className="min-w-0 flex-1 resize-none bg-transparent pt-2 text-3xl font-semibold tracking-tight text-ink outline-none [field-sizing:content] placeholder:text-faint"
          />
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <label className="flex h-9 items-center gap-1.5 rounded-xl border border-line bg-surface px-2.5 text-sm focus-within:border-accent/60">
            <Folder size={13} className="text-faint" />
            <input list="dm-note-topics" value={note.topic ?? ""} onChange={(e) => update({ topic: e.target.value || undefined })} placeholder="Topic (optional)" className="w-44 bg-transparent outline-none placeholder:text-faint" />
            <datalist id="dm-note-topics">{topics.map((t) => <option key={t} value={t} />)}</datalist>
          </label>
          <TagInput tags={note.tags} onChange={(tags) => update({ tags }, true)} />
        </div>
        <div className="mt-2 text-xs text-faint">
          Created {new Date(note.createdAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}
          {note.updatedAt !== note.createdAt && ` · edited ${new Date(note.updatedAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}`}
        </div>

        <RichEditor
          className="mt-5"
          value={note.html}
          minHeight={420}
          autoFocus={Boolean(note.title)}
          placeholder="Write anything… paste images, drop a video, or paste a YouTube link."
          onChange={(html) => update({ html })}
        />
      </div>
    </div>
  );
}
