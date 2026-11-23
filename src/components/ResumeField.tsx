"use client";

import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Download, ExternalLink, Eye, FileText, LoaderCircle, RefreshCw, Upload, X } from "lucide-react";
import { useAppUI } from "@/components/AppUI";
import { uploadFile } from "@/components/RichEditor";
import { useDB } from "@/components/StoreProvider";
import { cx } from "@/components/ui";
import { nowIso } from "@/lib/dates";
import type { ResumeFile } from "@/lib/types";

const ACCEPT = ".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export const resumeLabel = (name: string) => name.replace(/\.[^.]+$/, "").trim() || name;

export function fmtBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

const isPdf = (f: ResumeFile) => f.type === "application/pdf" || /\.pdf$/i.test(f.name);
const kind = (f: ResumeFile) => (isPdf(f) ? "PDF" : /\.docx?$/i.test(f.name) ? "Word" : "File");
export const resumeHref = (f: ResumeFile, download = false) => `${f.url}?${download ? "download" : "name"}=${encodeURIComponent(f.name)}`;

/** Upload, preview, download or reuse the resume sent with an application. */
export function ResumeField({ file, version, onChange }: { file?: ResumeFile; version?: string; onChange: (file: ResumeFile | undefined, version: string | undefined) => void }) {
  const { db } = useDB();
  const { toast } = useAppUI();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [preview, setPreview] = useState(false);

  const previous = [...new Map(db.applications.filter((a) => a.resumeFile).map((a) => [a.resumeFile!.url, a.resumeFile!])).values()]
    .filter((f) => f.url !== file?.url)
    .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt))
    .slice(0, 4);

  async function upload(f: File | undefined) {
    if (!f) return;
    if (!/\.(pdf|docx?)$/i.test(f.name)) return toast("Choose a PDF or Word document");
    if (f.size > 10 * 1024 * 1024) return toast("Resumes must be under 10 MB");
    setBusy(true);
    try {
      const url = await uploadFile(f, f.name);
      const next: ResumeFile = { url, name: f.name, size: f.size, type: f.type, uploadedAt: nowIso() };
      onChange(next, !version || version === (file && resumeLabel(file.name)) ? resumeLabel(f.name) : version);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="text-xs font-medium text-muted">
      <span className="mb-1.5 block">Resume used</span>
      <input ref={input} type="file" accept={ACCEPT} className="hidden" onChange={(e) => upload(e.target.files?.[0])} />
      {file ? (
        <div className="flex items-center gap-3 rounded-xl border border-line bg-surface-2 p-2.5">
          <button type="button" onClick={() => setPreview(true)} className="grid h-10 w-9 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent hover:brightness-95" aria-label="Preview resume">
            <FileText size={18} />
          </button>
          <div className="min-w-0 flex-1">
            <input
              value={version ?? ""}
              onChange={(e) => onChange(file, e.target.value || undefined)}
              placeholder={resumeLabel(file.name)}
              aria-label="Resume label"
              className="w-full truncate rounded-md bg-transparent px-1 py-0.5 text-sm font-medium text-ink outline-none hover:bg-surface focus:bg-surface focus:ring-1 focus:ring-accent"
            />
            <div className="truncate px-1 text-[11px] font-normal text-faint">{kind(file)} · {fmtBytes(file.size)} · {file.name}</div>
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            <IconBtn label="Preview" onClick={() => setPreview(true)}><Eye size={15} /></IconBtn>
            <a href={resumeHref(file, true)} download={file.name} title="Download" aria-label="Download" className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-sunken hover:text-ink"><Download size={15} /></a>
            <IconBtn label="Replace" onClick={() => input.current?.click()}>{busy ? <LoaderCircle size={15} className="animate-spin" /> : <RefreshCw size={15} />}</IconBtn>
            <IconBtn label="Remove" onClick={() => onChange(undefined, undefined)}><X size={15} /></IconBtn>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={() => input.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            upload(e.dataTransfer.files[0]);
          }}
          className={cx("flex w-full items-center gap-3 rounded-xl border border-dashed px-3 py-3 text-left transition-colors", over ? "border-accent bg-accent-soft" : "border-line hover:border-accent hover:bg-surface-2")}
        >
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-sunken text-muted">{busy ? <LoaderCircle size={16} className="animate-spin" /> : <Upload size={16} />}</span>
          <span>
            <span className="block text-sm font-medium text-ink">{busy ? "Uploading…" : "Upload the resume you sent"}</span>
            <span className="block font-normal text-faint">PDF or Word, up to 10 MB · drop it here or click</span>
          </span>
        </button>
      )}
      {previous.length > 0 && !busy && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 font-normal">
          <span className="text-faint">{file ? "Or switch to:" : "Or reuse:"}</span>
          {previous.map((f) => (
            <button key={f.url} type="button" onClick={() => onChange(f, resumeLabel(f.name))} title={f.name} className="inline-flex max-w-44 items-center gap-1 rounded-full border border-line px-2 py-0.5 text-[11px] text-ink-2 hover:border-accent hover:text-accent">
              <FileText size={11} className="shrink-0" /> <span className="truncate">{resumeLabel(f.name)}</span>
            </button>
          ))}
        </div>
      )}
      {preview && file && <ResumePreview file={file} title={version} onClose={() => setPreview(false)} />}
    </div>
  );
}

function IconBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} title={label} aria-label={label} className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-sunken hover:text-ink">
      {children}
    </button>
  );
}

/** Small resume link for board cards; opens the preview without opening the card. */
export function ResumeChip({ file, label }: { file: ResumeFile; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        draggable={false}
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        title={`Preview ${file.name}`}
        className="inline-flex max-w-full items-center gap-1 rounded-md px-1 text-[10px] text-faint hover:bg-sunken hover:text-accent"
      >
        <FileText size={10} className="shrink-0" /> <span className="truncate">{label || resumeLabel(file.name)}</span>
      </button>
      {open && <ResumePreview file={file} title={label} onClose={() => setOpen(false)} />}
    </>
  );
}

export function ResumePreview({ file, title, onClose }: { file: ResumeFile; title?: string; onClose: () => void }) {
  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.stopPropagation();
        onClose();
      }}
    >
      <div onClick={(e) => e.stopPropagation()} className="flex h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl bg-surface shadow-xl animate-in">
        <div className="flex items-center gap-3 border-b border-line px-5 py-3">
          <FileText size={18} className="shrink-0 text-accent" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold text-ink">{title || resumeLabel(file.name)}</div>
            <div className="truncate text-xs text-faint">{file.name} · {fmtBytes(file.size)}</div>
          </div>
          <a href={resumeHref(file, true)} download={file.name} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-medium text-ink-2 hover:bg-surface-2 hover:text-ink"><Download size={13} /> Download</a>
          {isPdf(file) && <a href={resumeHref(file)} target="_blank" rel="noreferrer" title="Open in new tab" className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-sunken hover:text-ink"><ExternalLink size={15} /></a>}
          <button type="button" autoFocus onClick={onClose} aria-label="Close preview" className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-sunken hover:text-ink"><X size={17} /></button>
        </div>
        {isPdf(file) ? (
          <iframe src={`${resumeHref(file)}#view=FitH`} title={file.name} className="min-h-0 flex-1 bg-sunken" />
        ) : (
          <div className="grid flex-1 place-items-center p-8 text-center">
            <div>
              <div className="mx-auto mb-4 grid h-16 w-14 place-items-center rounded-xl bg-accent-soft text-accent"><FileText size={28} /></div>
              <p className="text-sm font-medium text-ink">Word documents can&rsquo;t be previewed in the browser</p>
              <p className="mt-1 text-sm text-muted">Download it to open in Word, or upload a PDF copy for in-app preview.</p>
              <a href={resumeHref(file, true)} download={file.name} className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-xl bg-accent px-3.5 text-sm font-medium text-accent-fg hover:brightness-110"><Download size={14} /> Download {file.name}</a>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
