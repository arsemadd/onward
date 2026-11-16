"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { Area } from "@/lib/types";

export interface RunningTimer {
  mode: "focus" | "break";
  startedAt: number;
  plannedMin: number;
  label: string;
  area: Area;
  taskId?: string;
  goalId?: string;
  courseId?: string;
  distractions: number;
  pausedAt?: number;
  pausedMs: number;
}

interface FocusValue {
  timer: RunningTimer | null;
  elapsedMs: number;
  finished: RunningTimer | null;
  immersive: boolean;
  setImmersive: (on: boolean) => void;
  start: (t: Omit<RunningTimer, "startedAt" | "distractions" | "pausedMs">, opts?: { immersive?: boolean }) => void;
  togglePause: () => void;
  addDistraction: () => void;
  setLabel: (label: string) => void;
  extend: (min: number) => void;
  stop: () => void;
  clearFinished: () => void;
}

const KEY = "daymark.timer";
const FocusContext = createContext<FocusValue | null>(null);

function elapsedOf(t: RunningTimer, now: number) {
  return (t.pausedAt ?? now) - t.startedAt - t.pausedMs;
}

function notify(title: string, body: string) {
  if (typeof Notification !== "undefined" && Notification.permission === "granted") new Notification(title, { body, icon: "/daymark-192.png" });
}

function exitFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
}

export function FocusProvider({ children }: { children: React.ReactNode }) {
  const [timer, setTimer] = useState<RunningTimer | null>(() => {
    const raw = localStorage.getItem(KEY) ?? localStorage.getItem("life-os.timer");
    return raw ? (JSON.parse(raw) as RunningTimer) : null;
  });
  const [finished, setFinished] = useState<RunningTimer | null>(null);
  const [immersive, setImmersiveState] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const persist = useCallback((t: RunningTimer | null) => {
    setTimer(t);
    if (t) localStorage.setItem(KEY, JSON.stringify(t));
    else localStorage.removeItem(KEY);
  }, []);

  const setImmersive = useCallback((on: boolean) => {
    setImmersiveState(on);
    if (on) document.documentElement.requestFullscreen?.().catch(() => undefined);
    else exitFullscreen();
  }, []);

  const stop = useCallback(() => {
    if (timer?.mode === "focus") setFinished({ ...timer, pausedAt: timer.pausedAt ?? Date.now() });
    persist(null);
    setImmersiveState(false);
    exitFullscreen();
  }, [timer, persist]);

  useEffect(() => {
    if (!timer) return;
    const id = setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (!timer.pausedAt && elapsedOf(timer, n) >= timer.plannedMin * 60_000) {
        notify(timer.mode === "focus" ? "Focus session complete" : "Break is over", timer.mode === "focus" ? `What did you accomplish on "${timer.label}"?` : "Ready for the next session?");
        stop();
      }
    }, 1000);
    return () => clearInterval(id);
  }, [timer, stop]);

  useEffect(() => {
    const onChange = () => {
      if (!document.fullscreenElement) setImmersiveState((on) => on && Boolean(timer));
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, [timer]);

  const value: FocusValue = {
    timer,
    finished,
    immersive: immersive && Boolean(timer),
    setImmersive,
    elapsedMs: timer ? elapsedOf(timer, now) : 0,
    start: (t, opts) => {
      if (typeof Notification !== "undefined" && Notification.permission === "default") Notification.requestPermission();
      setNow(Date.now());
      persist({ ...t, startedAt: Date.now(), distractions: 0, pausedMs: 0 });
      if (opts?.immersive ?? t.mode === "focus") setImmersive(true);
    },
    togglePause: () => {
      if (!timer) return;
      if (timer.pausedAt) persist({ ...timer, pausedMs: timer.pausedMs + (Date.now() - timer.pausedAt), pausedAt: undefined });
      else persist({ ...timer, pausedAt: Date.now() });
    },
    addDistraction: () => timer && persist({ ...timer, distractions: timer.distractions + 1 }),
    setLabel: (label) => timer && persist({ ...timer, label }),
    extend: (min) => timer && persist({ ...timer, plannedMin: Math.max(1, timer.plannedMin + min) }),
    stop,
    clearFinished: () => setFinished(null),
  };
  return <FocusContext.Provider value={value}>{children}</FocusContext.Provider>;
}

export function useFocus() {
  const ctx = useContext(FocusContext);
  if (!ctx) throw new Error("useFocus must be used inside FocusProvider");
  return ctx;
}

export function fmtClock(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}
