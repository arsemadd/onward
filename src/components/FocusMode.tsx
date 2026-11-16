"use client";

import { useEffect } from "react";
import { Minimize2, Pause, Play, Plus, Square, Zap } from "lucide-react";
import { fmtClock, useFocus } from "./FocusProvider";
import { BrandMark } from "./brand";
import { Button, cx } from "./ui";

/** Distraction-free, full-screen focus view. Always dark, independent of the app theme. */
export function FocusMode() {
  const { timer, elapsedMs, immersive, setImmersive, togglePause, addDistraction, setLabel, extend, stop } = useFocus();

  useEffect(() => {
    if (!immersive) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      if (e.code === "Space") {
        e.preventDefault();
        togglePause();
      }
      if (e.key === "Escape") setImmersive(false);
      if (e.key.toLowerCase() === "d") addDistraction();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [immersive, togglePause, setImmersive, addDistraction]);

  if (!immersive || !timer) return null;

  const total = timer.plannedMin * 60_000;
  const remaining = total - elapsedMs;
  const ratio = Math.min(1, Math.max(0, elapsedMs / total));
  const size = 340;
  const r = size / 2 - 6;
  const angle = ratio * 2 * Math.PI - Math.PI / 2;
  const head = { x: size / 2 + r * Math.cos(angle), y: size / 2 + r * Math.sin(angle) };
  const status = timer.pausedAt ? "Paused" : timer.mode === "break" ? "On a break" : "Deep work active";

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-black text-white animate-in">
      <div className="flex items-center justify-between px-6 py-5 sm:px-10">
        <div className="flex items-center gap-2 text-sm text-white/50">
          <BrandMark size={22} /> daymark
        </div>
        <div className="flex items-center gap-4 text-xs text-white/40">
          {timer.distractions > 0 && <span>{timer.distractions} distraction{timer.distractions === 1 ? "" : "s"} logged</span>}
          <span className="hidden sm:inline">Space pause · D distraction · Esc exit</span>
        </div>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center gap-10 px-6">
        <div className="relative" style={{ width: size, height: size, maxWidth: "80vw", maxHeight: "80vw" }}>
          <svg viewBox={`0 0 ${size} ${size}`} className="h-full w-full">
            <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth={1.5} />
            <circle
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke="rgba(255,255,255,0.85)"
              strokeWidth={1.5}
              strokeDasharray={2 * Math.PI * r}
              strokeDashoffset={2 * Math.PI * r * (1 - ratio)}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
              className="transition-all duration-1000 ease-linear"
            />
            <circle cx={head.x} cy={head.y} r={3.5} fill="white" />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <div className={cx("font-sans text-[78px] font-extralight leading-none tracking-tight tabular-nums sm:text-[96px]", Boolean(timer.pausedAt) && "opacity-50")}>{fmtClock(remaining)}</div>
            <div className="mt-4 text-[11px] font-semibold uppercase tracking-[0.3em] text-white/45">{status}</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <Button variant="inverse" size="lg" className="min-w-36" onClick={togglePause}>
            {timer.pausedAt ? <Play size={16} /> : <Pause size={16} />} {timer.pausedAt ? "Resume" : "Pause"}
          </Button>
          <Button variant="outline-inverse" size="lg" className="min-w-40" onClick={stop}>
            <Square size={14} /> {timer.mode === "focus" ? "Stop & Log" : "End break"}
          </Button>
          <button aria-label="Exit full screen" title="Exit full screen (Esc)" onClick={() => setImmersive(false)} className="flex h-12 w-12 items-center justify-center rounded-full border border-white/15 text-white/70 hover:bg-white/10">
            <Minimize2 size={16} />
          </button>
        </div>

        <div className="w-full max-w-md">
          <input
            value={timer.label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="What is your intent?"
            className="w-full rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-3.5 text-center text-sm text-white/90 placeholder:text-white/30 focus:border-white/30 focus:outline-none"
          />
          {timer.mode === "focus" && (
            <div className="mt-4 flex justify-center gap-5 text-xs text-white/40">
              <button onClick={addDistraction} className="inline-flex items-center gap-1 hover:text-white/80"><Zap size={12} /> I got distracted</button>
              <button onClick={() => extend(5)} className="inline-flex items-center gap-1 hover:text-white/80"><Plus size={12} /> 5 min</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
