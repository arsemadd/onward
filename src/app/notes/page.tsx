"use client";

import { useState } from "react";
import { Check, CirclePlay, Folder, FolderInput, ImageIcon, Inbox, LayoutGrid, Mic, Pencil, Pin, Plus, Rows3, Search, SquareCheck, StickyNote, Tag, Trash2, X } from "lucide-react";
import { useAppUI } from "@/components/AppUI";
import { NoteEditor } from "@/components/NoteEditor";
import { useDB } from "@/components/StoreProvider";
import { Button, Card, Chip, Input, PageHeader, Segmented, Select, cx } from "@/components/ui";
import { nowIso, uid } from "@/lib/dates";
import { PINNED, allTags, allTopics, autoTitle, filterNotes, groupNotes, noteText, relativeTime, type DateFilter, type GroupBy, type NoteFilter, type SortBy } from "@/lib/noteBook";
import { noteMedia } from "@/lib/notes";
import type { Note } from "@/lib/types";

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function blankNote(topic?: string): Note {
  const now = nowIso();
  return { id: uid(), title: "", html: "", tags: [], topic: topic || undefined, createdAt: now, updatedAt: now };
}

const useNow = () => useState(() => Date.now())[0];

function QuickJot({ topic }: { topic?: string }) {
  const { upsert } = useDB();
  const { toast } = useAppUI();
  const [text, setText] = useState("");
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    const tags = [...new Set([...t.matchAll(/(?:^|\s)#([\p{L}\p{N}_-]+)/gu)].map((m) => m[1].toLowerCase()))];
    const body = t.replace(/(?:^|\s)#[\p{L}\p{N}_-]+/gu, "").trim() || t;
    const n = blankNote(topic);
    await upsert("notes", { ...n, html: body.split(/\n+/).map((p) => `<p>${escape(p)}</p>`).join(""), tags });
    setText("");
    toast(topic ? `Saved to ${topic}` : "Saved to Unsorted — group it later");
  }
  return (
    <form onSubmit={save} className="flex items-center gap-2 rounded-2xl bg-surface p-2 pl-4 shadow-card">
      <StickyNote size={16} className="shrink-0 text-accent" />
      <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Jot a quick note… use #tags, press Enter to save" className="h-9 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-faint" />
      <Button type="submit" variant="primary" size="sm" disabled={!text.trim()}>Save</Button>
    </form>
  );
}

function NoteCard({ note, list, selecting, selected, onToggle, onOpen, now }: { note: Note; list: boolean; selecting: boolean; selected: boolean; onToggle: () => void; onOpen: () => void; now: number }) {
  const media = noteMedia(note.html);
  const text = noteText(note).replace(/\[(image|video|audio)\]/g, "").trim();
  const hasTitle = Boolean(note.title.trim());
  const click = () => (selecting ? onToggle() : onOpen());

  const badges = (
    <span className="flex items-center gap-2 text-faint">
      {media.images.length > 0 && <span className="inline-flex items-center gap-0.5"><ImageIcon size={11} />{media.images.length}</span>}
      {media.videos > 0 && <span className="inline-flex items-center gap-0.5"><CirclePlay size={11} />{media.videos}</span>}
      {media.audio > 0 && <span className="inline-flex items-center gap-0.5"><Mic size={11} />{media.audio}</span>}
    </span>
  );

  if (list) {
    return (
      <button onClick={click} className={cx("group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-surface-2", selected && "bg-accent-soft")}>
        {selecting && <span className={cx("grid h-4 w-4 shrink-0 place-items-center rounded border", selected ? "border-accent bg-accent text-accent-fg" : "border-line")}>{selected && <Check size={11} />}</span>}
        <span className="w-6 shrink-0 text-center text-lg">{note.icon ?? "📝"}</span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 text-sm font-medium text-ink">{note.pinned && <Pin size={11} className="text-accent" />}<span className="truncate">{autoTitle(note)}</span></span>
          <span className="block truncate text-xs text-muted">{hasTitle ? text : ""}</span>
        </span>
        {note.topic && <span className="hidden shrink-0 rounded-full bg-sunken px-2 py-0.5 text-[11px] text-ink-2 sm:inline">{note.topic}</span>}
        <span className="hidden text-[11px] md:inline">{badges}</span>
        <span className="w-16 shrink-0 text-right text-[11px] text-faint">{relativeTime(note.updatedAt, now)}</span>
      </button>
    );
  }

  return (
    <div onClick={click} className={cx("group relative mb-3 cursor-pointer break-inside-avoid overflow-hidden rounded-2xl border bg-surface shadow-card transition-all hover:-translate-y-0.5 hover:border-accent/60", selected ? "border-accent ring-2 ring-accent/30" : "border-line")}>
      {selecting && <span className={cx("absolute right-3 top-3 z-10 grid h-5 w-5 place-items-center rounded-md border-2", selected ? "border-accent bg-accent text-accent-fg" : "border-white/80 bg-black/20")}>{selected && <Check size={12} />}</span>}
      {media.images[0] && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={media.images[0]} alt="" loading="lazy" className="max-h-48 w-full border-b border-line object-cover" />
      )}
      <div className="p-4">
        <div className="flex items-start gap-2">
          {note.icon && <span className="text-xl leading-none">{note.icon}</span>}
          <div className={cx("min-w-0 flex-1 font-semibold leading-snug text-ink", !hasTitle && "font-normal")}>{autoTitle(note)}</div>
          {note.pinned && <Pin size={13} className="mt-0.5 shrink-0 text-accent" />}
        </div>
        {hasTitle && text && <p className="mt-1.5 line-clamp-5 whitespace-pre-line text-sm leading-relaxed text-ink-2">{text}</p>}
        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
          {note.topic && <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 font-medium text-accent"><Folder size={10} />{note.topic}</span>}
          {note.tags.slice(0, 3).map((t) => <span key={t} className="rounded-full bg-sunken px-2 py-0.5 text-muted">#{t}</span>)}
          {note.tags.length > 3 && <span className="text-faint">+{note.tags.length - 3}</span>}
          <span className="ml-auto flex items-center gap-2">{badges}<span className="text-faint">{relativeTime(note.updatedAt, now)}</span></span>
        </div>
      </div>
    </div>
  );
}

function TopicRow({ label, icon, count, active, onClick, onRename }: { label: string; icon: React.ReactNode; count: number; active: boolean; onClick: () => void; onRename?: () => void }) {
  return (
    <div className={cx("group flex items-center rounded-xl text-sm transition-colors", active ? "bg-accent-soft font-semibold text-accent" : "text-ink-2 hover:bg-sunken")}>
      <button onClick={onClick} className="flex min-w-0 flex-1 items-center gap-2.5 px-3 py-1.5 text-left">
        {icon}
        <span className="truncate">{label}</span>
      </button>
      {onRename && <button onClick={onRename} title="Rename or delete topic" className="p-1 text-faint opacity-0 hover:text-ink group-hover:opacity-100"><Pencil size={12} /></button>}
      <span className="w-8 pr-3 text-right text-xs text-faint">{count}</span>
    </div>
  );
}

export default function NotesPage() {
  const { db, today, upsert, remove, updateSettings } = useDB();
  const { toast } = useAppUI();
  const now = useNow();
  const [open, setOpen] = useState<Note | null>(() => {
    const id = new URLSearchParams(window.location.search).get("open");
    return (id && db.notes.find((n) => n.id === id)) || null;
  });
  const [view, setView] = useState<"grid" | "list">(() => (localStorage.getItem("daymark.notes.view") as "grid" | "list") ?? "grid");
  const [group, setGroup] = useState<GroupBy>("none");
  const [filter, setFilter] = useState<NoteFilter>({ topic: null, tag: null, query: "", date: "any", from: "", to: "", sort: "updated" });
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [moveTo, setMoveTo] = useState("");
  const [bulkTag, setBulkTag] = useState("");

  const topics = allTopics(db);
  const tags = allTags(db);
  const notes = filterNotes(db.notes, filter, today);
  const groups = groupNotes(notes, group, today, filter.sort);
  const set = (patch: Partial<NoteFilter>) => setFilter((f) => ({ ...f, ...patch }));
  const currentTopic = filter.topic && filter.topic !== PINNED ? filter.topic : undefined;
  const filtered = filter.tag || filter.query || filter.date !== "any";

  const changeView = (v: "grid" | "list") => {
    setView(v);
    localStorage.setItem("daymark.notes.view", v);
  };

  function addTopic() {
    const name = prompt("New topic name")?.trim();
    if (!name) return;
    if (!topics.includes(name)) void updateSettings({ noteTopics: [...topics, name] });
    set({ topic: name });
  }

  function renameTopic(old: string) {
    const name = prompt(`Rename "${old}" (leave empty to delete the topic — its notes move to Unsorted)`, old);
    if (name === null) return;
    const next = name.trim();
    void upsert("notes", db.notes.filter((n) => n.topic === old).map((n) => ({ ...n, topic: next || undefined })));
    void updateSettings({ noteTopics: topics.flatMap((t) => (t === old ? (next ? [next] : []) : [t])).filter((t, i, a) => a.indexOf(t) === i) });
    set({ topic: next || null });
  }

  const chosen = db.notes.filter((n) => selected.includes(n.id));
  const endSelect = () => {
    setSelecting(false);
    setSelected([]);
  };
  async function bulkMove() {
    const topic = moveTo === "__new" ? prompt("New topic name")?.trim() : moveTo;
    if (topic === undefined || (moveTo === "__new" && !topic)) return;
    await upsert("notes", chosen.map((n) => ({ ...n, topic: topic || undefined })));
    if (topic && !topics.includes(topic)) void updateSettings({ noteTopics: [...topics, topic] });
    toast(`Moved ${chosen.length} note${chosen.length === 1 ? "" : "s"} to ${topic || "Unsorted"}`);
    setMoveTo("");
    endSelect();
  }
  async function bulkAddTag() {
    const t = bulkTag.trim().replace(/^#/, "").toLowerCase();
    if (!t) return;
    await upsert("notes", chosen.map((n) => (n.tags.includes(t) ? n : { ...n, tags: [...n.tags, t] })));
    toast(`Tagged ${chosen.length} with #${t}`);
    setBulkTag("");
  }

  const count = (pred: (n: Note) => boolean) => db.notes.filter(pred).length;
  const renderCards = (list: Note[]) =>
    view === "grid" ? (
      <div className="columns-1 gap-3 sm:columns-2 xl:columns-3">
        {list.map((n) => <NoteCard key={n.id} note={n} list={false} now={now} selecting={selecting} selected={selected.includes(n.id)} onToggle={() => setSelected((s) => (s.includes(n.id) ? s.filter((x) => x !== n.id) : [...s, n.id]))} onOpen={() => setOpen(n)} />)}
      </div>
    ) : (
      <Card padded={false} className="divide-y divide-line p-1.5">
        {list.map((n) => <NoteCard key={n.id} note={n} list now={now} selecting={selecting} selected={selected.includes(n.id)} onToggle={() => setSelected((s) => (s.includes(n.id) ? s.filter((x) => x !== n.id) : [...s, n.id]))} onOpen={() => setOpen(n)} />)}
      </Card>
    );

  return (
    <>
      <PageHeader
        eyebrow="Capture"
        title="Notes"
        subtitle="Jot first, organise later. Add pictures, videos and links, then group notes by topic and find them by tag or date."
        actions={<Button variant="primary" onClick={() => setOpen(blankNote(currentTopic))}><Plus size={14} /> New note</Button>}
      />

      <div className="grid gap-5 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <aside className="space-y-3 lg:sticky lg:top-20 lg:self-start">
          <Card padded={false} className="p-2">
            <TopicRow label="All notes" icon={<StickyNote size={15} />} count={db.notes.length} active={filter.topic === null} onClick={() => set({ topic: null })} />
            <TopicRow label="Pinned" icon={<Pin size={15} />} count={count((n) => Boolean(n.pinned))} active={filter.topic === PINNED} onClick={() => set({ topic: PINNED })} />
            <TopicRow label="Unsorted" icon={<Inbox size={15} />} count={count((n) => !n.topic)} active={filter.topic === ""} onClick={() => set({ topic: "" })} />
            <div className="mb-1 mt-3 flex items-center justify-between px-3 text-xs font-semibold text-muted">
              Topics
              <button onClick={addTopic} title="New topic" className="rounded p-0.5 hover:bg-sunken hover:text-ink"><Plus size={13} /></button>
            </div>
            {topics.length === 0 && <div className="px-3 pb-2 text-xs text-faint">Create topics like “Work”, “Ideas” or “Recipes”.</div>}
            {topics.map((t) => <TopicRow key={t} label={t} icon={<Folder size={15} />} count={count((n) => n.topic === t)} active={filter.topic === t} onClick={() => set({ topic: t })} onRename={() => renameTopic(t)} />)}
          </Card>
          {tags.length > 0 && (
            <Card padded={false} className="p-3">
              <div className="mb-2 px-1 text-xs font-semibold text-muted">Tags</div>
              <div className="flex flex-wrap gap-1">
                {tags.map(({ tag, count }) => (
                  <button key={tag} onClick={() => set({ tag: filter.tag === tag ? null : tag })} className={cx("rounded-full px-2 py-0.5 text-xs transition-colors", filter.tag === tag ? "bg-accent text-accent-fg" : "bg-sunken text-ink-2 hover:bg-line")}>#{tag} <span className="opacity-60">{count}</span></button>
                ))}
              </div>
            </Card>
          )}
        </aside>

        <div className="min-w-0 space-y-4">
          <QuickJot topic={currentTopic} />

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-48 flex-1">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
              <Input className="pl-8" placeholder="Search notes" value={filter.query} onChange={(e) => set({ query: e.target.value })} />
            </div>
            <div className="w-36 shrink-0"><Select aria-label="Date" value={filter.date} onChange={(e) => set({ date: e.target.value as DateFilter })} options={[{ value: "any", label: "Any date" }, { value: "today", label: "Today" }, { value: "week", label: "Last 7 days" }, { value: "month", label: "Last 30 days" }, { value: "custom", label: "Date range…" }]} /></div>
            <div className="w-44 shrink-0"><Select aria-label="Sort" value={filter.sort} onChange={(e) => set({ sort: e.target.value as SortBy })} options={[{ value: "updated", label: "Recently edited" }, { value: "created", label: "Newest first" }, { value: "oldest", label: "Oldest first" }, { value: "title", label: "Title A–Z" }]} /></div>
            <Segmented value={group} onChange={setGroup} options={[{ value: "none", label: "No groups" }, { value: "topic", label: "By topic" }, { value: "date", label: "By date" }]} />
            <Segmented value={view} onChange={changeView} options={[{ value: "grid", label: <LayoutGrid size={14} aria-label="Cards" /> }, { value: "list", label: <Rows3 size={14} aria-label="List" /> }]} />
            <Button variant={selecting ? "soft" : "ghost"} onClick={() => (selecting ? endSelect() : setSelecting(true))}><SquareCheck size={14} /> {selecting ? "Done" : "Select"}</Button>
          </div>

          {filter.date === "custom" && (
            <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
              From <span className="w-40"><Input type="date" value={filter.from} onChange={(e) => set({ from: e.target.value })} /></span>
              to <span className="w-40"><Input type="date" value={filter.to} onChange={(e) => set({ to: e.target.value })} /></span>
            </div>
          )}

          {(filtered || filter.topic !== null) && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
              {notes.length} note{notes.length === 1 ? "" : "s"}
              {filter.topic !== null && <Chip active onClick={() => set({ topic: null })}>{filter.topic === PINNED ? "Pinned" : filter.topic || "Unsorted"} <X size={11} /></Chip>}
              {filter.tag && <Chip active onClick={() => set({ tag: null })}>#{filter.tag} <X size={11} /></Chip>}
              {filter.date !== "any" && <Chip active onClick={() => set({ date: "any" })}>{filter.date === "custom" ? "Date range" : filter.date === "today" ? "Today" : filter.date === "week" ? "Last 7 days" : "Last 30 days"} <X size={11} /></Chip>}
              {filter.query && <Chip active onClick={() => set({ query: "" })}>“{filter.query}” <X size={11} /></Chip>}
            </div>
          )}

          {notes.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-line px-6 py-16 text-center">
              <div className="text-4xl">🗒️</div>
              <div className="mt-3 font-medium text-ink">{db.notes.length ? "No notes match these filters" : "Your notebook is empty"}</div>
              <p className="mx-auto mt-1 max-w-sm text-sm text-muted">{db.notes.length ? "Try clearing a filter or searching for something else." : "Jot something above, or create a full note with pictures, videos and links."}</p>
              {!db.notes.length && <Button className="mt-4" variant="primary" onClick={() => setOpen(blankNote(currentTopic))}><Plus size={14} /> New note</Button>}
            </div>
          ) : (
            groups.map((g) => (
              <section key={g.key || "all"}>
                {g.key && (
                  <h2 className="mb-2 mt-2 flex items-center gap-2 text-sm font-semibold text-ink">
                    {group === "topic" ? <Folder size={14} className="text-accent" /> : null}
                    {g.key} <span className="text-xs font-normal text-faint">{g.notes.length}</span>
                  </h2>
                )}
                {renderCards(g.notes)}
              </section>
            ))
          )}
        </div>
      </div>

      {selecting && (
        <div className="fixed inset-x-0 bottom-4 z-30 mx-auto flex w-fit max-w-[calc(100%-2rem)] flex-wrap items-center gap-2 rounded-2xl border border-line bg-surface p-2 pl-4 shadow-xl animate-in">
          <span className="text-sm font-medium text-ink">{selected.length} selected</span>
          <button onClick={() => setSelected(selected.length === notes.length ? [] : notes.map((n) => n.id))} className="text-xs text-accent hover:underline">{selected.length === notes.length ? "Clear" : "Select all"}</button>
          <span className="mx-1 h-5 w-px bg-line" />
          <Select className="h-9 w-40!" value={moveTo} onChange={(e) => setMoveTo(e.target.value)} disabled={!selected.length} options={[{ value: "", label: "Move to…" }, ...topics.map((t) => ({ value: t, label: t })), { value: "__unsorted", label: "Unsorted" }, { value: "__new", label: "+ New topic" }]} />
          <Button size="sm" disabled={!selected.length || !moveTo} onClick={() => { if (moveTo === "__unsorted") setMoveTo(""); void (moveTo === "__unsorted" ? upsert("notes", chosen.map((n) => ({ ...n, topic: undefined }))).then(() => { toast(`Moved ${chosen.length} to Unsorted`); endSelect(); }) : bulkMove()); }}><FolderInput size={14} /> Move</Button>
          <span className="flex items-center gap-1">
            <Input className="h-9 w-28!" placeholder="#tag" value={bulkTag} onChange={(e) => setBulkTag(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void bulkAddTag()} />
            <Button size="sm" disabled={!selected.length || !bulkTag.trim()} onClick={() => void bulkAddTag()}><Tag size={14} /></Button>
          </span>
          <Button size="sm" variant="danger" disabled={!selected.length} onClick={() => { if (confirm(`Delete ${selected.length} note${selected.length === 1 ? "" : "s"}?`)) { void remove("notes", selected); endSelect(); } }}><Trash2 size={14} /></Button>
          <Button size="sm" variant="ghost" onClick={endSelect}><X size={14} /></Button>
        </div>
      )}

      {open && <NoteEditor key={open.id} note={db.notes.find((n) => n.id === open.id) ?? open} onClose={() => setOpen(null)} />}
    </>
  );
}
