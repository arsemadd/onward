"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { CaptureKind } from "@/lib/capture";

type Theme = "light" | "dark";

interface AppUIValue {
  theme: Theme;
  toggleTheme: () => void;
  capture: { open: boolean; text?: string; kind?: CaptureKind };
  openCapture: (opts?: { text?: string; kind?: CaptureKind }) => void;
  closeCapture: () => void;
  toasts: { id: number; text: string }[];
  toast: (text: string) => void;
}

const Ctx = createContext<AppUIValue | null>(null);

export function AppUIProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<Theme>(() => (document.documentElement.classList.contains("dark") ? "dark" : "light"));
  const [capture, setCapture] = useState<AppUIValue["capture"]>({ open: false });
  const [toasts, setToasts] = useState<AppUIValue["toasts"]>([]);

  const toggleTheme = useCallback(() => {
    setTheme((t) => {
      const next = t === "dark" ? "light" : "dark";
      document.documentElement.classList.toggle("dark", next === "dark");
      localStorage.setItem("daymark.theme", next);
      return next;
    });
  }, []);

  const openCapture = useCallback((opts?: { text?: string; kind?: CaptureKind }) => setCapture({ open: true, ...opts }), []);
  const closeCapture = useCallback(() => setCapture({ open: false }), []);

  const toast = useCallback((text: string) => {
    const id = Date.now() + Math.random();
    setToasts((ts) => [...ts, { id, text }]);
    setTimeout(() => setToasts((ts) => ts.filter((t) => t.id !== id)), 3500);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCapture((c) => (c.open ? { open: false } : { open: true }));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return <Ctx.Provider value={{ theme, toggleTheme, capture, openCapture, closeCapture, toasts, toast }}>{children}</Ctx.Provider>;
}

export function useAppUI() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAppUI must be used inside AppUIProvider");
  return ctx;
}
