"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import Highlight from "@tiptap/extension-highlight";
import { Placeholder } from "@tiptap/extension-placeholder";
import { TaskItem } from "@tiptap/extension-task-item";
import { TaskList } from "@tiptap/extension-task-list";
import {
  Bold,
  Code,
  Film,
  LoaderCircle,
  Smile,
  MonitorPlay,
  Heading2,
  Heading3,
  Highlighter,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  Strikethrough,
  Underline as UnderlineIcon,
  Undo2,
} from "lucide-react";
import { Embed, Media, toEmbedSrc } from "./editorMedia";
import { cx } from "./ui";

const HIGHLIGHTS = [
  { name: "Yellow", color: "#fde68a" },
  { name: "Green", color: "#bbf7d0" },
  { name: "Blue", color: "#bfdbfe" },
  { name: "Pink", color: "#fbcfe8" },
];

/** Vercel rejects request bodies over 4.5 MB, so bigger files go straight to storage when deployed. */
const DIRECT_LIMIT = 4 * 1024 * 1024;

export async function uploadFile(file: Blob, filename = "file"): Promise<string> {
  if (file.size > DIRECT_LIMIT) {
    const res = await fetch("/api/uploads", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: file.type, size: file.size, name: filename }) });
    const plan = (await res.json()) as { direct?: boolean; uploadUrl?: string; url?: string; error?: string };
    if (!res.ok) throw new Error(plan.error ?? "Upload failed");
    if (plan.direct && plan.uploadUrl && plan.url) {
      const form = new FormData();
      form.append("cacheControl", "31536000");
      form.append("", file, filename);
      const put = await fetch(plan.uploadUrl, { method: "PUT", body: form });
      if (!put.ok) throw new Error(`Upload failed (${put.status})`);
      return plan.url;
    }
  }
  const body = new FormData();
  body.append("file", file, filename);
  const res = await fetch("/api/uploads", { method: "POST", body });
  const data = (await res.json()) as { url?: string; error?: string };
  if (!res.ok || !data.url) throw new Error(data.error ?? "Upload failed");
  return data.url;
}

export const uploadImage = (file: File) => uploadFile(file, file.name);

const isMediaFile = (f: File) => /^(image|video|audio)\//.test(f.type);

type Busy = (delta: number) => void;

function insertFiles(editor: Editor, files: File[], onBusy: Busy, pos?: number) {
  for (const file of files.filter(isMediaFile)) {
    onBusy(1);
    uploadFile(file, file.name)
      .then((src) => {
        const chain = editor.chain().focus();
        const at = pos === undefined ? chain : chain.setTextSelection(pos);
        if (file.type.startsWith("image/")) at.setImage({ src, alt: file.name }).run();
        else at.insertContent([{ type: "media", attrs: { src, kind: file.type.startsWith("audio/") ? "audio" : "video" } }, { type: "paragraph" }]).run();
      })
      .catch((err: Error) => alert(err.message))
      .finally(() => onBusy(-1));
  }
}

const EMOJI = ["⭐", "✅", "❗", "❓", "💡", "📌", "📎", "🔥", "🎯", "🚀", "📈", "📉", "🧠", "📚", "📝", "🗓️", "⏰", "💬", "🤝", "💼", "💰", "🏃", "🙏", "❤️", "😊", "😅", "🤔", "👀", "👍", "👎", "⚠️", "🔗"];

function EmojiTool({ editor }: { editor: Editor }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative">
      <Tool label="Insert emoji / icon" active={open} onClick={() => setOpen(!open)}><Smile size={15} /></Tool>
      {open && (
        <>
          <span className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <span className="absolute left-0 top-9 z-40 grid w-64 grid-cols-8 gap-0.5 rounded-xl border border-line bg-surface p-2 shadow-xl">
            {EMOJI.map((e) => (
              <button key={e} type="button" onMouseDown={(ev) => ev.preventDefault()} onClick={() => { editor.chain().focus().insertContent(e).run(); setOpen(false); }} className="grid h-7 w-7 place-items-center rounded-md text-base hover:bg-sunken">{e}</button>
            ))}
          </span>
        </>
      )}
    </span>
  );
}

function Tool({ label, active, onClick, children, disabled }: { label: string; active?: boolean; onClick: () => void; children: React.ReactNode; disabled?: boolean }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cx("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors disabled:opacity-30", active ? "bg-accent-soft text-accent" : "text-muted hover:bg-sunken hover:text-ink")}
    >
      {children}
    </button>
  );
}

function Toolbar({ editor, onBusy, busy }: { editor: Editor; onBusy: Busy; busy: number }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLInputElement>(null);
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      underline: e.isActive("underline"),
      strike: e.isActive("strike"),
      h2: e.isActive("heading", { level: 2 }),
      h3: e.isActive("heading", { level: 3 }),
      bullet: e.isActive("bulletList"),
      ordered: e.isActive("orderedList"),
      task: e.isActive("taskList"),
      quote: e.isActive("blockquote"),
      code: e.isActive("codeBlock"),
      link: e.isActive("link"),
      highlight: HIGHLIGHTS.find((h) => e.isActive("highlight", { color: h.color }))?.color,
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });
  const sep = <span className="mx-1 h-5 w-px shrink-0 bg-line" />;

  function setLink() {
    const prev = editor.getAttributes("link").href as string | undefined;
    const url = prompt("Link URL", prev ?? "https://");
    if (url === null) return;
    if (!url.trim() || url === "https://") editor.chain().focus().extendMarkRange("link").unsetLink().run();
    else editor.chain().focus().extendMarkRange("link").setLink({ href: url.trim() }).run();
  }

  function embed() {
    const url = prompt("Paste a YouTube or Vimeo link");
    if (!url) return;
    const src = toEmbedSrc(url);
    if (src) editor.chain().focus().insertContent([{ type: "embed", attrs: { src } }, { type: "paragraph" }]).run();
    else if (/^https?:\/\/\S+\.(mp4|webm|mov)(\?\S*)?$/i.test(url.trim())) editor.chain().focus().insertContent([{ type: "media", attrs: { src: url.trim(), kind: "video" } }, { type: "paragraph" }]).run();
    else alert("That link isn't a YouTube or Vimeo video. Use the video button to upload a file instead.");
  }

  return (
    <div className="flex flex-wrap items-center gap-0.5 border-b border-line bg-surface-2/60 px-2 py-1.5">
      <Tool label="Heading" active={s.h2} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}><Heading2 size={16} /></Tool>
      <Tool label="Subheading" active={s.h3} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}><Heading3 size={16} /></Tool>
      {sep}
      <Tool label="Bold (Ctrl+B)" active={s.bold} onClick={() => editor.chain().focus().toggleBold().run()}><Bold size={15} /></Tool>
      <Tool label="Italic (Ctrl+I)" active={s.italic} onClick={() => editor.chain().focus().toggleItalic().run()}><Italic size={15} /></Tool>
      <Tool label="Underline (Ctrl+U)" active={s.underline} onClick={() => editor.chain().focus().toggleUnderline().run()}><UnderlineIcon size={15} /></Tool>
      <Tool label="Strikethrough" active={s.strike} onClick={() => editor.chain().focus().toggleStrike().run()}><Strikethrough size={15} /></Tool>
      <span className="ml-1 flex items-center gap-0.5 rounded-lg px-1" title="Highlight">
        <Highlighter size={14} className="mr-0.5 text-muted" />
        {HIGHLIGHTS.map((h) => (
          <button
            key={h.color}
            type="button"
            title={`${h.name} highlight`}
            aria-label={`${h.name} highlight`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => (s.highlight === h.color ? editor.chain().focus().unsetHighlight().run() : editor.chain().focus().setHighlight({ color: h.color }).run())}
            className={cx("h-5 w-5 rounded-full border-2", s.highlight === h.color ? "border-ink" : "border-transparent")}
            style={{ background: h.color }}
          />
        ))}
      </span>
      {sep}
      <Tool label="Bulleted list" active={s.bullet} onClick={() => editor.chain().focus().toggleBulletList().run()}><List size={16} /></Tool>
      <Tool label="Numbered list" active={s.ordered} onClick={() => editor.chain().focus().toggleOrderedList().run()}><ListOrdered size={16} /></Tool>
      <Tool label="Checklist" active={s.task} onClick={() => editor.chain().focus().toggleTaskList().run()}><ListChecks size={16} /></Tool>
      <Tool label="Quote" active={s.quote} onClick={() => editor.chain().focus().toggleBlockquote().run()}><Quote size={15} /></Tool>
      <Tool label="Code block" active={s.code} onClick={() => editor.chain().focus().toggleCodeBlock().run()}><Code size={15} /></Tool>
      <Tool label="Divider" onClick={() => editor.chain().focus().setHorizontalRule().run()}><Minus size={16} /></Tool>
      {sep}
      <Tool label="Link" active={s.link} onClick={setLink}><Link2 size={15} /></Tool>
      <Tool label="Insert image (or paste / drop one)" onClick={() => fileRef.current?.click()}><ImagePlus size={16} /></Tool>
      <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/gif,image/webp" multiple className="hidden" onChange={(e) => { insertFiles(editor, [...(e.target.files ?? [])], onBusy); e.target.value = ""; }} />
      <Tool label="Upload video or audio" onClick={() => videoRef.current?.click()}><Film size={16} /></Tool>
      <input ref={videoRef} type="file" accept="video/mp4,video/webm,video/quicktime,audio/*" multiple className="hidden" onChange={(e) => { insertFiles(editor, [...(e.target.files ?? [])], onBusy); e.target.value = ""; }} />
      <Tool label="Embed YouTube / Vimeo" onClick={embed}><MonitorPlay size={16} /></Tool>
      <EmojiTool editor={editor} />
      {busy > 0 && <span className="ml-2 flex items-center gap-1.5 text-xs text-muted"><LoaderCircle size={13} className="animate-spin" /> Uploading{busy > 1 ? ` ${busy} files` : ""}…</span>}
      <span className="ml-auto flex">
        <Tool label="Undo (Ctrl+Z)" disabled={!s.canUndo} onClick={() => editor.chain().focus().undo().run()}><Undo2 size={15} /></Tool>
        <Tool label="Redo (Ctrl+Shift+Z)" disabled={!s.canRedo} onClick={() => editor.chain().focus().redo().run()}><Redo2 size={15} /></Tool>
      </span>
    </div>
  );
}

/**
 * Rich-text note editor. Uncontrolled after mount: `value` is the initial HTML;
 * remount with a new `key` to load different content.
 */
export function RichEditor({ value, onChange, placeholder = "Start writing…", minHeight = 160, autoFocus, className }: { value: string; onChange: (html: string) => void; placeholder?: string; minHeight?: number; autoFocus?: boolean; className?: string }) {
  const editorRef = useRef<Editor | null>(null);
  const onChangeRef = useRef(onChange);
  const [busy, setBusy] = useState(0);
  const onBusy = useCallback((d: number) => setBusy((b) => Math.max(0, b + d)), []);
  const busyRef = useRef(onBusy);
  const editor = useEditor({
    immediatelyRender: false,
    autofocus: autoFocus ? "end" : false,
    content: value,
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] }, link: { openOnClick: false, autolink: true, defaultProtocol: "https" } }),
      Highlight.configure({ multicolor: true }),
      Image.configure({ allowBase64: false }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({ placeholder }),
      Media,
      Embed,
    ],
    editorProps: {
      attributes: { class: "dm-editor focus:outline-none", style: `min-height:${minHeight}px` },
      handlePaste: (view, event) => {
        const files = [...(event.clipboardData?.files ?? [])].filter(isMediaFile);
        if (editorRef.current && files.length) {
          insertFiles(editorRef.current, files, busyRef.current);
          return true;
        }
        const text = event.clipboardData?.getData("text/plain")?.trim() ?? "";
        const src = /^https?:\/\/\S+$/.test(text) ? toEmbedSrc(text) : null;
        if (src && editorRef.current) {
          editorRef.current.chain().focus().insertContent([{ type: "embed", attrs: { src } }, { type: "paragraph" }]).run();
          return true;
        }
        return false;
      },
      handleDrop: (view, event) => {
        const files = [...(event.dataTransfer?.files ?? [])].filter(isMediaFile);
        if (!files.length || !editorRef.current) return false;
        const pos = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos;
        insertFiles(editorRef.current, files, busyRef.current, pos);
        return true;
      },
    },
    onUpdate: ({ editor: e }) => onChangeRef.current(e.isEmpty ? "" : e.getHTML()),
  });
  useEffect(() => {
    editorRef.current = editor;
    onChangeRef.current = onChange;
    busyRef.current = onBusy;
  });

  return (
    <div className={cx("overflow-hidden rounded-2xl border border-line bg-surface focus-within:border-accent/60", className)}>
      {editor ? <Toolbar editor={editor} onBusy={onBusy} busy={busy} /> : <div className="h-11 border-b border-line bg-surface-2/60" />}
      <EditorContent editor={editor} className="cursor-text px-4 py-3" />
    </div>
  );
}
