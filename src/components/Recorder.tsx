"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, CircleStop, LoaderCircle, Mic, Trash2 } from "lucide-react";
import { uploadFile } from "./RichEditor";
import { Badge, Button, cx } from "./ui";
import { nowIso, uid } from "@/lib/dates";
import { analyzeAnswer } from "@/lib/interview";
import type { Recording } from "@/lib/types";

type SpeechResultList = { length: number; [i: number]: { isFinal: boolean; 0: { transcript: string } } };
type SpeechRec = { continuous: boolean; interimResults: boolean; lang: string; onresult: ((e: { resultIndex: number; results: SpeechResultList }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null; start: () => void; stop: () => void };

function speechCtor(): (new () => SpeechRec) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const canTranscribe = () => Boolean(speechCtor());

export const fmtSec = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export function useTranscribePref() {
  const [on, setOn] = useState(() => localStorage.getItem("daymark.transcribe") === "1");
  const set = (v: boolean) => {
    setOn(v);
    localStorage.setItem("daymark.transcribe", v ? "1" : "0");
  };
  return [on, set] as const;
}

export interface RecorderResult {
  blob: Blob;
  kind: "audio" | "video";
  durationSec: number;
  transcript: string;
}

/** MediaRecorder wrapper with optional live speech-to-text (Chrome's speech service). */
export function useRecorder() {
  const [state, setState] = useState<"idle" | "requesting" | "recording">("idle");
  const [elapsed, setElapsed] = useState(0);
  const [live, setLive] = useState("");
  const [error, setError] = useState("");
  const [stream, setStream] = useState<MediaStream | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const started = useRef(0);
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);
  const speech = useRef<SpeechRec | null>(null);
  const finalText = useRef("");
  const active = useRef(false);
  const kindRef = useRef<"audio" | "video">("audio");

  const cleanup = () => {
    active.current = false;
    if (tick.current) clearInterval(tick.current);
    tick.current = null;
    speech.current?.stop();
    speech.current = null;
    rec.current?.stream.getTracks().forEach((t) => t.stop());
    setStream(null);
  };
  const cleanupRef = useRef(cleanup);
  useEffect(() => {
    cleanupRef.current = cleanup;
  });
  useEffect(() => () => cleanupRef.current(), []);

  async function start(kind: "audio" | "video", transcribe: boolean) {
    setError("");
    setState("requesting");
    try {
      const media = await navigator.mediaDevices.getUserMedia(kind === "video" ? { audio: true, video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" } } : { audio: true });
      const types = kind === "video" ? ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"] : ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"];
      const mimeType = types.find((t) => MediaRecorder.isTypeSupported(t));
      const r = new MediaRecorder(media, mimeType ? { mimeType } : undefined);
      chunks.current = [];
      r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      r.start(1000);
      rec.current = r;
      kindRef.current = kind;
      setStream(media);
      started.current = Date.now();
      setElapsed(0);
      tick.current = setInterval(() => setElapsed((Date.now() - started.current) / 1000), 250);
      finalText.current = "";
      setLive("");
      active.current = true;
      const Ctor = transcribe ? speechCtor() : null;
      if (Ctor) {
        const s = new Ctor();
        s.continuous = true;
        s.interimResults = true;
        s.lang = navigator.language || "en-US";
        s.onresult = (e) => {
          let interim = "";
          for (let i = e.resultIndex; i < e.results.length; i++) {
            const r0 = e.results[i];
            if (r0.isFinal) finalText.current += `${r0[0].transcript.trim()} `;
            else interim += r0[0].transcript;
          }
          setLive(`${finalText.current}${interim}`.trim());
        };
        s.onend = () => active.current && speech.current === s && s.start();
        s.onerror = () => undefined;
        s.start();
        speech.current = s;
      }
      setState("recording");
    } catch (err) {
      cleanup();
      setState("idle");
      setError((err as Error).name === "NotAllowedError" ? "Microphone/camera permission was blocked. Allow it in the browser's site settings." : (err as Error).message);
    }
  }

  function stop(): Promise<RecorderResult | null> {
    const r = rec.current;
    if (!r) return Promise.resolve(null);
    return new Promise((resolve) => {
      r.onstop = () => {
        const durationSec = Math.round((Date.now() - started.current) / 1000);
        const blob = new Blob(chunks.current, { type: (r.mimeType || (kindRef.current === "video" ? "video/webm" : "audio/webm")).split(";")[0] });
        const transcript = finalText.current.trim();
        cleanup();
        rec.current = null;
        setState("idle");
        resolve({ blob, kind: kindRef.current, durationSec, transcript });
      };
      r.stop();
    });
  }

  function cancel() {
    if (rec.current) {
      rec.current.onstop = null;
      rec.current.stop();
      rec.current = null;
    }
    cleanup();
    setState("idle");
  }

  return { state, elapsed, live, error, stream, start, stop, cancel };
}

export async function saveRecording(r: RecorderResult): Promise<Recording> {
  const url = await uploadFile(r.blob, `answer.${r.blob.type.includes("mp4") ? "mp4" : r.blob.type.includes("ogg") ? "ogg" : "webm"}`);
  return { id: uid(), url, kind: r.kind, durationSec: r.durationSec, transcript: r.transcript || undefined, createdAt: nowIso() };
}

export function LivePreview({ stream, className }: { stream: MediaStream | null; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.srcObject = stream;
  }, [stream]);
  if (!stream || !stream.getVideoTracks().length) return null;
  return <video ref={ref} autoPlay muted playsInline className={cx("-scale-x-100 rounded-2xl bg-black object-cover", className)} />;
}

/** Inline “record an answer” control for one question. */
export function RecordAnswer({ onSaved, limitSec }: { onSaved: (r: Recording) => void; limitSec?: number }) {
  const rec = useRecorder();
  const [transcribe, setTranscribe] = useTranscribePref();
  const [kind, setKind] = useState<"audio" | "video">("audio");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  async function finish() {
    const r = await rec.stop();
    if (!r) return;
    setSaving(true);
    try {
      onSaved(await saveRecording(r));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  if (rec.state === "recording") {
    const over = limitSec && rec.elapsed > limitSec;
    return (
      <div className="space-y-2 rounded-2xl border border-danger/30 bg-danger-soft/40 p-3">
        <div className="flex items-center gap-3">
          <span className="relative flex h-3 w-3"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-danger opacity-60" /><span className="relative inline-flex h-3 w-3 rounded-full bg-danger" /></span>
          <span className={cx("font-mono text-sm tabular-nums", over ? "text-danger" : "text-ink")}>{fmtSec(rec.elapsed)}{limitSec ? ` / ${fmtSec(limitSec)}` : ""}</span>
          <span className="text-xs text-muted">Recording {kind}…</span>
          <span className="ml-auto flex gap-1.5">
            <Button size="sm" variant="ghost" onClick={rec.cancel}>Discard</Button>
            <Button size="sm" variant="danger" onClick={() => void finish()}><CircleStop size={14} /> Stop & save</Button>
          </span>
        </div>
        <LivePreview stream={rec.stream} className="aspect-video w-full max-w-sm" />
        {transcribe && <p className="min-h-5 text-sm italic text-ink-2">{rec.live || "Listening…"}</p>}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" variant="soft" disabled={rec.state === "requesting" || saving} onClick={() => void rec.start(kind, transcribe)}>
        {saving ? <><LoaderCircle size={14} className="animate-spin" /> Saving…</> : kind === "video" ? <><Camera size={14} /> Record video answer</> : <><Mic size={14} /> Record answer</>}
      </Button>
      <span className="inline-flex rounded-lg bg-sunken p-0.5 text-xs">
        {(["audio", "video"] as const).map((k) => (
          <button key={k} type="button" onClick={() => setKind(k)} className={cx("rounded-md px-2 py-1", kind === k ? "bg-surface text-ink shadow-sm" : "text-muted")}>{k === "audio" ? "Voice" : "Camera"}</button>
        ))}
      </span>
      {canTranscribe() && (
        <label className="flex items-center gap-1.5 text-xs text-muted" title="Uses your browser's speech service (Chrome sends audio to Google for this). Off by default.">
          <input type="checkbox" checked={transcribe} onChange={(e) => setTranscribe(e.target.checked)} className="accent-[var(--accent)]" /> Live transcript & feedback
        </label>
      )}
      {(rec.error || err) && <span className="text-xs text-danger">{rec.error || err}</span>}
    </div>
  );
}

/** Playback with local delivery feedback when a transcript exists. */
export function RecordingItem({ rec, onDelete, compact }: { rec: Recording; onDelete?: () => void; compact?: boolean }) {
  const a = rec.transcript ? analyzeAnswer(rec.transcript, rec.durationSec) : null;
  return (
    <div className="rounded-2xl border border-line bg-surface-2/50 p-3">
      <div className="mb-2 flex items-center gap-2 text-xs text-muted">
        {rec.kind === "video" ? <Camera size={12} /> : <Mic size={12} />}
        {new Date(rec.createdAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })} · {fmtSec(rec.durationSec)}
        {a && <><span>·</span><span>{a.words} words</span>{a.wpm > 0 && <span>· {a.wpm} wpm</span>}</>}
        {onDelete && <button onClick={() => confirm("Delete this recording?") && onDelete()} className="ml-auto rounded p-1 text-faint hover:text-danger" aria-label="Delete recording"><Trash2 size={13} /></button>}
      </div>
      {rec.kind === "video" ? <video src={rec.url} controls preload="metadata" className="aspect-video w-full max-w-md rounded-xl bg-black" /> : <audio src={rec.url} controls preload="metadata" className="w-full" />}
      {a && !compact && (
        <div className="mt-2 space-y-2">
          <div className="flex flex-wrap gap-1">
            {(["situation", "task", "action", "result"] as const).map((k) => <Badge key={k} tone={a.star[k] ? "success" : "neutral"}>{a.star[k] ? "✓" : "○"} {k[0].toUpperCase() + k.slice(1)}</Badge>)}
            {a.fillerCount > 0 && <Badge tone={a.fillerCount / Math.max(1, a.words) > 0.04 ? "warn" : "neutral"}>{a.fillerCount} filler{a.fillerCount === 1 ? "" : "s"}</Badge>}
          </div>
          {a.tips.length > 0 && <ul className="list-disc space-y-0.5 pl-5 text-xs text-ink-2">{a.tips.map((t) => <li key={t}>{t}</li>)}</ul>}
          <details className="text-xs text-muted"><summary className="cursor-pointer">Transcript</summary><p className="mt-1 whitespace-pre-wrap text-ink-2">{rec.transcript}</p></details>
        </div>
      )}
    </div>
  );
}
