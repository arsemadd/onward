"use client";

import { useEffect, useRef } from "react";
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
import { cx } from "./ui";

const HIGHLIGHTS = [
  { name: "Yellow", color: "#fde68a" },
  { name: "Green", color: "#bbf7d0" },
  { name: "Blue", color: "#bfdbfe" },
  { name: "Pink", color: "#fbcfe8" },
];

export async function uploadImage(file: File): Promise<string> {
  const body = new FormData();
  body.append("file", file);
  const res = await fetch("/api/uploads", { method: "POST", body });
  const data = (await res.json()) as { url?: string; error?: string };
  if (!res.ok || !data.url) throw new Error(data.error ?? "Upload failed");
  return data.url;
}

function insertImages(editor: Editor, files: File[], pos?: number) {
  for (const file of files.filter((f) => f.type.startsWith("image/"))) {
    uploadImage(file)
      .then((src) => {
        const chain = editor.chain().focus();
        (pos === undefined ? chain : chain.setTextSelection(pos)).setImage({ src, alt: file.name }).run();
      })
      .catch((err: Error) => alert(err.message));
  }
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

function Toolbar({ editor }: { editor: Editor }) {
  const fileRef = useRef<HTMLInputElement>(null);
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
      <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/gif,image/webp" multiple className="hidden" onChange={(e) => { insertImages(editor, [...(e.target.files ?? [])]); e.target.value = ""; }} />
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
    ],
    editorProps: {
      attributes: { class: "dm-editor focus:outline-none", style: `min-height:${minHeight}px` },
      handlePaste: (view, event) => {
        const files = [...(event.clipboardData?.files ?? [])].filter((f) => f.type.startsWith("image/"));
        if (!files.length || !editorRef.current) return false;
        insertImages(editorRef.current, files);
        return true;
      },
      handleDrop: (view, event) => {
        const files = [...(event.dataTransfer?.files ?? [])].filter((f) => f.type.startsWith("image/"));
        if (!files.length || !editorRef.current) return false;
        const pos = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos;
        insertImages(editorRef.current, files, pos);
        return true;
      },
    },
    onUpdate: ({ editor: e }) => onChangeRef.current(e.isEmpty ? "" : e.getHTML()),
  });
  useEffect(() => {
    editorRef.current = editor;
    onChangeRef.current = onChange;
  });

  return (
    <div className={cx("overflow-hidden rounded-2xl border border-line bg-surface focus-within:border-accent/60", className)}>
      {editor ? <Toolbar editor={editor} /> : <div className="h-11 border-b border-line bg-surface-2/60" />}
      <EditorContent editor={editor} className="cursor-text px-4 py-3" />
    </div>
  );
}
