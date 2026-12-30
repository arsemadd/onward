"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  BarChart3,
  Bell,
  BookOpen,
  Briefcase,
  CalendarCheck,
  ClipboardCheck,
  Heart,
  Home,
  Landmark,
  Maximize2,
  Menu,
  MessageCircle,
  Mic,
  StickyNote,
  Moon,
  Plus,
  Search,
  Settings as SettingsIcon,
  Sun,
  Target,
  Timer,
  X,
} from "lucide-react";
import { useAppUI } from "./AppUI";
import { Wordmark } from "./brand";
import { FocusMode } from "./FocusMode";
import { fmtClock, useFocus } from "./FocusProvider";
import { QuickCapture } from "./QuickCapture";
import { SessionWrapUp } from "./SessionWrapUp";
import { useStore } from "./StoreProvider";
import { AreaDot, IconButton, Kbd, cx } from "./ui";
import { todayStr } from "@/lib/dates";
import { isOpen, notifications, type Notice } from "@/lib/engine";
import { dueReminders, reminderMessage } from "@/lib/reminders";
import { AREAS, type DB } from "@/lib/types";

const NAV = [
  { href: "/", label: "Today", icon: Home },
  { href: "/plan", label: "Plan", icon: CalendarCheck },
  { href: "/goals", label: "Goals", icon: Target },
  { href: "/focus", label: "Focus", icon: Timer },
  { href: "/career", label: "Career", icon: Briefcase },
  { href: "/finance", label: "Finance", icon: Landmark },
  { href: "/interview", label: "Interview prep", icon: Mic },
  { href: "/learning", label: "Learning", icon: BookOpen },
  { href: "/notes", label: "Notes", icon: StickyNote },
  { href: "/life", label: "Life", icon: Heart },
];

const NAV_2 = [
  { href: "/review", label: "Review", icon: ClipboardCheck },
  { href: "/insights", label: "Insights", icon: BarChart3 },
  { href: "/assistant", label: "Assistant", icon: MessageCircle },
  { href: "/settings", label: "Settings", icon: SettingsIcon },
];

/** Daily roll-ups may repeat once a day; follow-ups repeat only when their detail changes; everything else fires once. */
function noticeKey(n: Notice, today: string) {
  if (["overdue", "daily", "weekly"].includes(n.id)) return `${n.id}:${today}`;
  if (n.id.startsWith("fu-")) return `${n.id}|${n.detail ?? ""}`;
  return n.id;
}

const canNotify = () => typeof Notification !== "undefined" && Notification.permission === "granted";

function DesktopNotifier() {
  const { db, upsert, updateSettings } = useStore();
  const { toast } = useAppUI();
  const router = useRouter();
  const latest = useRef({ db, upsert, updateSettings, toast, router });
  useEffect(() => {
    latest.current = { db, upsert, updateSettings, toast, router };
  });

  useEffect(() => {
    let busy = false;
    const pending = (db: DB, now: number) => {
      const today = todayStr();
      const rem = dueReminders(db, now);
      const notified = db.settings.notified;
      const alerts = canNotify() || !notified
        ? notifications(db, today, new Date(now)).filter((n) => n.level !== "info" && !n.id.startsWith("rem-")).map((n) => ({ n, key: noticeKey(n, today) })).filter((x) => !notified?.[x.key])
        : [];
      return { rem, alerts, seeding: !notified };
    };

    const show = (title: string, body: string | undefined, tag: string, href: string, sticky = false) => {
      if (!canNotify()) return;
      const n = new Notification(title, { body, tag, icon: "/onward-192.png", requireInteraction: sticky });
      n.onclick = () => {
        window.focus();
        latest.current.router.push(href);
        n.close();
      };
    };

    const check = async () => {
      const local = latest.current.db;
      if (busy || !local) return;
      const quick = pending(local, Date.now());
      if (!quick.rem.tasks.length && !quick.rem.apps.length && !quick.alerts.length) return;
      busy = true;
      try {
        const res = await fetch("/api/db", { cache: "no-store" });
        if (!res.ok) return;
        const fresh = (await res.json()) as DB;
        const now = Date.now();
        const { rem, alerts, seeding } = pending(fresh, now);
        const { upsert, updateSettings, toast } = latest.current;
        const at = new Date(now).toISOString();

        if (rem.tasks.length) await upsert("tasks", rem.tasks.map((t) => ({ ...t, remindedAt: at })));
        if (rem.apps.length) await upsert("applications", rem.apps.map((a) => ({ ...a, remindedAt: at })));
        if (alerts.length) {
          const cutoff = new Date(now - 45 * 86_400_000).toISOString();
          const kept = Object.fromEntries(Object.entries(fresh.settings.notified ?? {}).filter(([, v]) => v >= cutoff));
          await updateSettings({ notified: { ...kept, ...Object.fromEntries(alerts.map((x) => [x.key, at])) } });
        }

        for (const task of rem.tasks) {
          const m = reminderMessage({ task });
          toast(m.title);
          show(m.title, m.body, `rem-${task.id}`, m.href, true);
        }
        for (const app of rem.apps) {
          const m = reminderMessage({ app });
          toast(m.title);
          show(m.title, m.body, `rem-${app.id}`, m.href, true);
        }
        if (!seeding) for (const { n } of alerts) show(n.title, n.detail, n.id, n.href);
      } finally {
        busy = false;
      }
    };

    const first = window.setTimeout(check, 3_000);
    const id = window.setInterval(check, 20_000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, []);
  return null;
}

function NavLink({ href, label, icon: Icon, onClick }: { href: string; label: string; icon: typeof Home; onClick?: () => void }) {
  const path = usePathname();
  const active = href === "/" ? path === "/" : path.startsWith(href);
  return (
    <Link href={href} onClick={onClick} className={cx("flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors", active ? "bg-accent-soft font-semibold text-accent" : "text-ink-2 hover:bg-sunken hover:text-ink")}>
      <Icon size={17} strokeWidth={active ? 2.2 : 1.8} />
      {label}
    </Link>
  );
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { db } = useStore();
  const { timer, elapsedMs, setImmersive } = useFocus();
  const counts = Object.fromEntries(AREAS.map((a) => [a.id, db?.tasks.filter((t) => isOpen(t) && t.area === a.id).length ?? 0]));

  return (
    <div className="flex h-full flex-col gap-3 overflow-y-auto p-3">
      <div className="px-2 py-2"><Wordmark /></div>
      <nav className="space-y-0.5 rounded-2xl bg-surface p-2 shadow-card">
        {NAV.map((n) => <NavLink key={n.href} {...n} onClick={onNavigate} />)}
      </nav>
      <nav className="space-y-0.5 rounded-2xl bg-surface p-2 shadow-card">
        {NAV_2.map((n) => <NavLink key={n.href} {...n} onClick={onNavigate} />)}
      </nav>
      <div className="rounded-2xl bg-surface p-2 shadow-card">
        <div className="px-3 pb-1 pt-2 text-xs font-semibold text-muted">My areas</div>
        {AREAS.filter((a) => a.id !== "personal").map((a) => (
          <Link key={a.id} href={a.id === "career" ? "/career" : a.id === "learning" ? "/learning" : a.id === "finance" ? "/finance" : ["spiritual", "health", "relationships"].includes(a.id) ? "/life" : "/plan"} onClick={onNavigate} className="flex items-center gap-3 rounded-xl px-3 py-1.5 text-sm text-ink-2 hover:bg-sunken">
            <AreaDot area={a.id} />
            <span className="flex-1">{a.label}</span>
            {counts[a.id] > 0 && <span className="text-xs text-faint">{counts[a.id]}</span>}
          </Link>
        ))}
      </div>
      <div className="flex-1" />
      {timer && (
        <button onClick={() => setImmersive(true)} className="group rounded-2xl bg-mint p-4 text-left">
          <div className="flex items-center justify-between text-xs font-medium text-accent">
            {timer.mode === "focus" ? "Focusing" : "Break"}{timer.pausedAt ? " · paused" : ""}
            <Maximize2 size={13} className="opacity-60 group-hover:opacity-100" />
          </div>
          <div className="mt-1 font-mono text-2xl font-semibold text-ink tabular-nums">{fmtClock(timer.plannedMin * 60_000 - elapsedMs)}</div>
          <div className="truncate text-xs text-ink-2">{timer.label}</div>
        </button>
      )}
    </div>
  );
}

function NotificationsMenu() {
  const { db, today } = useStore();
  const [open, setOpen] = useState(false);
  const notes = db ? notifications(db, today) : [];
  const urgent = notes.filter((n) => n.level !== "info").length;
  return (
    <div className="relative">
      <IconButton label="Notifications" onClick={() => setOpen(!open)} className="relative">
        <Bell size={18} />
        {urgent > 0 && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-danger ring-2 ring-surface" />}
      </IconButton>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-40 mt-2 w-80 rounded-2xl border border-line bg-surface p-2 shadow-xl animate-in">
            <div className="px-3 py-2 text-xs font-semibold text-muted">Needs attention</div>
            {notes.length === 0 && <div className="px-3 pb-3 text-sm text-muted">You&rsquo;re all caught up.</div>}
            {notes.slice(0, 8).map((n) => (
              <Link key={n.id} href={n.href} onClick={() => setOpen(false)} className="flex gap-2.5 rounded-xl px-3 py-2 hover:bg-surface-2">
                <span className={cx("mt-1.5 h-2 w-2 shrink-0 rounded-full", n.level === "urgent" ? "bg-danger" : n.level === "soon" ? "bg-warn" : "bg-info")} />
                <span className="min-w-0">
                  <span className="block truncate text-sm text-ink">{n.title}</span>
                  {n.detail && <span className="block truncate text-xs text-muted">{n.detail}</span>}
                </span>
              </Link>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function TopBar({ onMenu }: { onMenu: () => void }) {
  const { db } = useStore();
  const { theme, toggleTheme, openCapture } = useAppUI();
  const initial = (db?.settings.name || "D").trim().charAt(0).toUpperCase();
  return (
    <header className="sticky top-0 z-20 flex items-center gap-2 bg-bg/80 px-4 py-3 backdrop-blur-md sm:px-6 lg:px-8 print:hidden">
      <IconButton label="Menu" className="lg:hidden" onClick={onMenu}><Menu size={18} /></IconButton>
      <button onClick={() => openCapture()} className="flex h-11 min-w-0 flex-1 items-center gap-3 rounded-2xl bg-surface px-4 text-left text-sm text-faint shadow-card transition-colors hover:text-muted sm:max-w-xl">
        <Search size={16} className="shrink-0" />
        <span className="truncate">Capture a task, job, workout or appointment…</span>
        <span className="ml-auto hidden sm:inline"><Kbd>Ctrl K</Kbd></span>
      </button>
      <div className="ml-auto flex items-center gap-1">
        <IconButton label={theme === "dark" ? "Light mode" : "Dark mode"} onClick={toggleTheme}>{theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}</IconButton>
        <NotificationsMenu />
        <Link href="/settings" className="ml-1 flex h-9 w-9 items-center justify-center rounded-full bg-brand text-sm font-semibold text-white" title="Settings">{initial}</Link>
      </div>
    </header>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const { db, error } = useStore();
  const { openCapture, toasts } = useAppUI();
  const [open, setOpen] = useState(false);

  return (
    <div className="min-h-screen bg-bg">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block print:hidden">
        <Sidebar />
      </aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/30" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-72 bg-bg shadow-xl animate-in">
            <IconButton label="Close menu" className="absolute right-3 top-4 z-10" onClick={() => setOpen(false)}><X size={18} /></IconButton>
            <Sidebar onNavigate={() => setOpen(false)} />
          </div>
        </div>
      )}

      <main className="min-w-0 lg:pl-64 print:pl-0">
        <TopBar onMenu={() => setOpen(true)} />
        <div className="mx-auto max-w-[1280px] px-4 pb-24 pt-2 sm:px-6 lg:px-8">
          {error && <div className="mb-4 rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{error}</div>}
          {db ? children : <div className="py-20 text-center text-muted">Loading…</div>}
        </div>
      </main>

      <button onClick={() => openCapture()} aria-label="Quick capture" className="fixed bottom-5 right-5 z-20 flex h-14 w-14 items-center justify-center rounded-full bg-accent text-accent-fg shadow-xl lg:hidden print:hidden">
        <Plus size={24} />
      </button>

      <div className="pointer-events-none fixed bottom-5 left-1/2 z-[70] flex -translate-x-1/2 flex-col items-center gap-2">
        {toasts.map((t) => <div key={t.id} className="rounded-full bg-ink px-4 py-2 text-sm text-bg shadow-lg animate-in">{t.text}</div>)}
      </div>

      {db && <QuickCapture />}
      {db && <SessionWrapUp />}
      <DesktopNotifier />
      <FocusMode />
    </div>
  );
}
