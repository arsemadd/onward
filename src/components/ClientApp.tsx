"use client";

import dynamic from "next/dynamic";
import { BrandMark } from "./brand";

/** The app reads local state (timer, theme, notifications) on load, so it renders client-side only. */
const AppRoot = dynamic(() => import("./AppRoot").then((m) => m.AppRoot), {
  ssr: false,
  loading: () => (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 text-muted">
      <BrandMark size={48} />
      <span className="text-sm">Opening Daymark…</span>
    </div>
  ),
});

export function ClientApp({ children }: { children: React.ReactNode }) {
  return <AppRoot>{children}</AppRoot>;
}
