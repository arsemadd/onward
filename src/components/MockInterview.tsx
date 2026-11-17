"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronRight, LoaderCircle, Mic, SkipForward, Star, Volume2, X } from "lucide-react";
import { LivePreview, RecordingItem, fmtSec, saveRecording, useRecorder } from "./Recorder";
import { Button, Textarea, cx } from "./ui";
import { nowIso, uid } from "@/lib/dates";
import { CATEGORY_META } from "@/lib/interview";
import type { MockAnswer, MockSession, PrepQuestion } from "@/lib/types";

export interface MockSettings {
  kind: "audio" | "video";
  transcribe: boolean;
  thinkSec: number;
  limitSec: number;
  speak: boolean;
}

type Phase = "ready" | "think" | "answer" | "review";

function say(text: string) {
  if (typeof speechSynthesis === "undefined") return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = 0.98;
  speechSynthesis.speak(u);
}

export function MockInterview({ company, questions, settings, onFinish, onClose }: { company: string; questions: PrepQuestion[]; settings: MockSettings; onFinish: (s: MockSession) => void; onClose: () => void }) {
  const rec = useRecorder();
  const [phase, setPhase] = useState<Phase>("ready");
  const [index, setIndex] = useState(0);
  const [thinkLeft, setThinkLeft] = useState(settings.thinkSec);
  const [answers, setAnswers] = useState<(MockAnswer & { uploading?: boolean })[]>([]);
  const thinkStart = useRef(0);
  const q = questions[index];

  const beginAnswer = () => {
    setPhase("answer");
    void rec.start(settings.kind, settings.transcribe);
  };
  const beginRef = useRef(beginAnswer);
  useEffect(() => {
    beginRef.current = beginAnswer;
  });

  const goTo = (i: number) => {
    setIndex(i);
    if (settings.speak) say(questions[i].text);
    if (settings.thinkSec <= 0) return beginAnswer();
    thinkStart.current = Date.now();
    setThinkLeft(settings.thinkSec);
    setPhase("think");
  };

  useEffect(() => {
    if (phase !== "think") return;
    const id = setInterval(() => {
      const left = settings.thinkSec - Math.floor((Date.now() - thinkStart.current) / 1000);
      setThinkLeft(left);
      if (left <= 0) {
        clearInterval(id);
        beginRef.current();
      }
    }, 200);
    return () => clearInterval(id);
  }, [phase, index, settings.thinkSec]);

  const advance = async (skip = false) => {
    const qi = index;
    const question = questions[qi];
    if (skip) {
      rec.cancel();
      setAnswers((a) => [...a, { questionId: question.id, durationSec: 0 }]);
    } else {
      const r = await rec.stop();
      if (r) {
        setAnswers((a) => [...a, { questionId: question.id, durationSec: r.durationSec, uploading: true }]);
        saveRecording(r)
          .then((recording) => setAnswers((a) => a.map((x) => (x.questionId === question.id ? { ...x, recording, uploading: false } : x))))
          .catch(() => setAnswers((a) => a.map((x) => (x.questionId === question.id ? { ...x, uploading: false } : x))));
      }
    }
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
    if (qi + 1 < questions.length) goTo(qi + 1);
    else setPhase("review");
  };
  const advanceRef = useRef(advance);
  useEffect(() => {
    advanceRef.current = advance;
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === "TEXTAREA") return;
      if (e.key === "Escape") {
        if (confirm("Leave the mock interview? Unsaved answers will be lost.")) {
          rec.cancel();
          onClose();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [rec, onClose]);

  const exit = () => {
    if (phase === "ready" || phase === "review" || confirm("Leave the mock interview? Unsaved answers will be lost.")) {
      rec.cancel();
      if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
      onClose();
    }
  };

  const update = (qid: string, patch: Partial<MockAnswer>) => setAnswers((a) => a.map((x) => (x.questionId === qid ? { ...x, ...patch } : x)));
  const uploading = answers.some((a) => a.uploading);
  const over = phase === "answer" && rec.elapsed > settings.limitSec;

  return (
    <div className="fixed inset-0 z-[60] flex flex-col overflow-y-auto bg-[#0c100f] text-white animate-in">
      <div className="flex items-center gap-3 px-6 py-4">
        <span className="text-sm text-white/60">Mock interview{company ? ` · ${company}` : ""}</span>
        {phase !== "ready" && phase !== "review" && (
          <span className="flex flex-1 items-center gap-3">
            <span className="text-sm tabular-nums text-white/80">Question {index + 1} of {questions.length}</span>
            <span className="h-1 max-w-64 flex-1 overflow-hidden rounded-full bg-white/10"><span className="block h-full bg-white/70 transition-all" style={{ width: `${((index + (phase === "answer" ? 0.5 : 0)) / questions.length) * 100}%` }} /></span>
          </span>
        )}
        <button onClick={exit} className="ml-auto rounded-full p-2 text-white/60 hover:bg-white/10 hover:text-white" aria-label="Exit"><X size={20} /></button>
      </div>

      {phase === "ready" && (
        <div className="mx-auto flex max-w-xl flex-1 flex-col items-center justify-center px-6 text-center">
          <div className="grid h-16 w-16 place-items-center rounded-full bg-white/10"><Mic size={26} /></div>
          <h1 className="mt-6 text-3xl font-light">Ready for {questions.length} questions?</h1>
          <p className="mt-3 text-white/60">
            Each question gives you {settings.thinkSec ? `${settings.thinkSec} seconds to think, then ` : ""}records your {settings.kind === "video" ? "camera and voice" : "voice"}. Aim for about {fmtSec(settings.limitSec)} per answer.
            {settings.speak ? " The interviewer reads each question aloud." : ""}
          </p>
          <Button size="lg" variant="inverse" className="mt-8" onClick={() => goTo(0)}>Start interview</Button>
          <p className="mt-3 text-xs text-white/40">Your browser will ask for {settings.kind === "video" ? "camera and microphone" : "microphone"} access the first time.</p>
        </div>
      )}

      {(phase === "think" || phase === "answer") && q && (
        <div className="relative mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center px-6 pb-16">
          <span className="text-xs font-semibold uppercase tracking-[0.2em] text-white/40">{CATEGORY_META[q.category].label}</span>
          <h1 className="mt-4 text-3xl font-light leading-snug sm:text-4xl">{q.text}</h1>
          {settings.speak && <button onClick={() => say(q.text)} className="mt-3 flex w-fit items-center gap-1.5 text-xs text-white/50 hover:text-white"><Volume2 size={13} /> Repeat question</button>}

          {phase === "think" ? (
            <div className="mt-12 flex items-center gap-6">
              <div className="font-mono text-6xl font-extralight tabular-nums">{Math.max(0, thinkLeft)}</div>
              <div className="text-white/60">seconds to think.<br />Structure: situation → task → action → result.</div>
              <Button variant="inverse" className="ml-auto" onClick={beginAnswer}>Start answering <ChevronRight size={15} /></Button>
            </div>
          ) : (
            <div className="mt-12 space-y-5">
              <div className="flex flex-wrap items-center gap-4">
                <span className="relative flex h-3.5 w-3.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-60" /><span className="relative inline-flex h-3.5 w-3.5 rounded-full bg-red-500" /></span>
                <span className={cx("font-mono text-5xl font-extralight tabular-nums", over && "text-amber-300")}>{fmtSec(rec.elapsed)}</span>
                <span className="text-sm text-white/50">{over ? "Over time — wrap up" : `of ~${fmtSec(settings.limitSec)}`}</span>
                <span className="ml-auto flex gap-2">
                  <Button variant="outline-inverse" onClick={() => void advance(true)}><SkipForward size={15} /> Skip</Button>
                  <Button variant="inverse" disabled={rec.state !== "recording"} onClick={() => void advanceRef.current()}>{index + 1 < questions.length ? "Next question" : "Finish"} <ChevronRight size={15} /></Button>
                </span>
              </div>
              {rec.error && <p className="text-sm text-red-300">{rec.error}</p>}
              {settings.transcribe && <p className="min-h-12 max-w-3xl text-lg font-light italic text-white/70">{rec.live || "Listening…"}</p>}
            </div>
          )}
          <LivePreview stream={rec.stream} className="absolute bottom-6 right-6 hidden aspect-video w-64 shadow-2xl ring-1 ring-white/10 md:block" />
        </div>
      )}

      {phase === "review" && (
        <div className="mx-auto w-full max-w-3xl flex-1 px-6 pb-16">
          <h1 className="text-3xl font-light">Review your answers</h1>
          <p className="mt-2 text-white/60">Play each answer back, rate it honestly and note what to improve. Ratings of 4–5 mark the question as confident.</p>
          <div className="mt-8 space-y-4">
            {answers.map((a, i) => {
              const question = questions.find((x) => x.id === a.questionId);
              return (
                <div key={a.questionId} className="rounded-3xl bg-white p-5 text-ink">
                  <div className="text-xs text-muted">Question {i + 1}</div>
                  <div className="mt-1 font-medium">{question?.text}</div>
                  <div className="mt-3">
                    {a.uploading ? <div className="flex items-center gap-2 text-sm text-muted"><LoaderCircle size={14} className="animate-spin" /> Saving recording…</div> : a.recording ? <RecordingItem rec={a.recording} /> : <div className="text-sm text-muted">{a.durationSec ? "Recording failed to save." : "Skipped"}</div>}
                  </div>
                  <div className="mt-3 flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button key={n} onClick={() => update(a.questionId, { rating: n })} aria-label={`${n} stars`} className="p-0.5"><Star size={20} className={cx(n <= (a.rating ?? 0) ? "fill-amber-400 text-amber-400" : "text-line")} /></button>
                    ))}
                    <span className="ml-2 text-xs text-muted">{a.rating ? ["", "Needs work", "Getting there", "OK", "Good", "Great"][a.rating] : "Rate this answer"}</span>
                  </div>
                  <Textarea className="mt-2 min-h-14" placeholder="What would you improve next time?" value={a.note ?? ""} onChange={(e) => update(a.questionId, { note: e.target.value })} />
                </div>
              );
            })}
          </div>
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="outline-inverse" onClick={exit}>Discard</Button>
            <Button variant="inverse" disabled={uploading} onClick={() => onFinish({ id: uid(), at: nowIso(), answers: answers.map((a) => ({ questionId: a.questionId, recording: a.recording, durationSec: a.durationSec, rating: a.rating, note: a.note })) })}>{uploading ? "Saving recordings…" : "Save session"}</Button>
          </div>
        </div>
      )}
    </div>
  );
}
