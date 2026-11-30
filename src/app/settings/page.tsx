"use client";

import { useEffect, useState } from "react";
import { Download, LogOut, Moon, Sun, Upload } from "lucide-react";
import { useAppUI } from "@/components/AppUI";
import { GoogleSettings } from "@/components/GmailCard";
import { useDB } from "@/components/StoreProvider";
import { Badge, Button, Card, Input, Label, PageHeader, Segmented, cx } from "@/components/ui";
import { parseIcs } from "@/lib/ics";
import type { DB } from "@/lib/types";

const INTEGRATIONS: { name: string; status: "working" | "partial" | "pending"; detail: string }[] = [
  { name: "Chrome extension", status: "working", detail: "Permission-based site tracking and one-click job/course capture." },
  { name: "Gmail", status: "working", detail: "Read-only. Job confirmations, interview invites, rejections and offers update your pipeline every 15 minutes." },
  { name: "Google Calendar", status: "working", detail: "Read-only sync of your primary calendar. .ics import still works for other calendars." },
  { name: "LinkedIn", status: "partial", detail: "Assisted capture through the extension. LinkedIn's API doesn't expose your application activity." },
  { name: "AI model", status: "partial", detail: "Rule-based analysis built in. Set AI_API_KEY (and optionally AI_MODEL, AI_BASE_URL) in .env.local for an LLM." },
  { name: "Android companion", status: "pending", detail: "Release 4 — UsageStatsManager-based screen time." },
];

export default function SettingsPage() {
  const { db, upsert, remove, updateSettings, replaceAll } = useDB();
  const s = db.settings;
  const { theme, toggleTheme } = useAppUI();
  const [me, setMe] = useState<{ auth: boolean; cloud: boolean; email: string | null } | null>(null);
  useEffect(() => {
    fetch("/api/auth/me").then((r) => r.json()).then(setMe).catch(() => undefined);
  }, []);

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- an API route that redirects to Google, not a page
    window.location.href = `${window.location.origin}/api/auth/login`;
  }
  const [msg, setMsg] = useState(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get("google") === "connected") return "Google connected. Your first Gmail and Calendar sync is running.";
    return q.get("google_error") ? `Google: ${q.get("google_error")}` : "";
  });

  async function importIcs(file: File) {
    const events = parseIcs(await file.text());
    const keys = new Set(db.events.map((e) => `${e.externalId ?? e.title}|${e.start}`));
    const fresh = events.filter((e) => !keys.has(`${e.externalId ?? e.title}|${e.start}`));
    if (fresh.length) await upsert("events", fresh);
    setMsg(`Imported ${fresh.length} events (${events.length - fresh.length} already present).`);
  }

  function exportData() {
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `daymark-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  }

  async function importData(file: File) {
    if (!confirm("Replace ALL current data with this export?")) return;
    const res = await fetch("/api/db", { method: "POST", headers: { "Content-Type": "application/json" }, body: await file.text() });
    if (!res.ok) return setMsg((await res.json()).error ?? "Import failed");
    replaceAll((await res.json()) as DB);
    setMsg("Data imported.");
  }

  async function reset(mode: "seed" | "empty") {
    if (!confirm(mode === "empty" ? "Delete everything? This cannot be undone." : "Reset to starter goals and routines? All other data will be deleted.")) return;
    const res = await fetch(`/api/db?reset=${mode}`, { method: "POST" });
    replaceAll((await res.json()) as DB);
    setMsg(mode === "empty" ? "All data deleted." : "Reset to starter data.");
  }

  return (
    <>
      <PageHeader
        title="Settings"
        subtitle={me?.cloud ? "Targets, integrations and your data. Stored in your private Supabase project." : "Targets, integrations and your data. Everything is stored locally on this PC."}
        actions={me?.auth && me.email ? <div className="flex items-center gap-2 text-sm text-muted"><span className="hidden sm:inline">{me.email}</span><Button onClick={signOut}><LogOut size={14} /> Sign out</Button></div> : undefined}
      />
      {msg && <div className={cx("mb-4 rounded-2xl px-4 py-2.5 text-sm", msg.startsWith("Google:") ? "bg-danger-soft text-danger" : "bg-accent-soft text-accent")}>{msg}</div>}

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="lg:col-span-2"><GoogleSettings /></div>

        <Card title="Appearance & startup">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-sm text-ink">Theme</div>
              <div className="text-xs text-muted">Follows your system until you choose. Ctrl+K opens quick capture anywhere.</div>
            </div>
            <Segmented value={theme} onChange={(v) => v !== theme && toggleTheme()} options={[{ value: "light", label: <span className="flex items-center gap-1.5"><Sun size={13} /> Light</span> }, { value: "dark", label: <span className="flex items-center gap-1.5"><Moon size={13} /> Dark</span> }]} />
          </div>
          <div className="mt-4 rounded-2xl bg-surface-2 p-4 text-sm text-ink-2">
            Daymark starts quietly when you sign in to Windows and opens in its own window from the <b>Daymark</b> desktop shortcut. To reinstall or remove the shortcuts, run <code>scripts\install-windows.ps1</code> (add <code>-Uninstall</code> to remove).
          </div>
        </Card>
        <Card title="Profile & targets">
          <div className="grid gap-3 sm:grid-cols-2">
            <Label text="Your name" className="sm:col-span-2"><Input defaultValue={s.name} onBlur={(e) => updateSettings({ name: e.target.value })} /></Label>
            <Label text="Daily focus target (minutes)"><Input type="number" defaultValue={s.dailyFocusTargetMin} onBlur={(e) => updateSettings({ dailyFocusTargetMin: Number(e.target.value) || 120 })} /></Label>
            <Label text="Weekly applications target"><Input type="number" defaultValue={s.weeklyApplicationsTarget} onBlur={(e) => updateSettings({ weeklyApplicationsTarget: Number(e.target.value) || 5 })} /></Label>
            <Label text="Follow up after (days)"><Input type="number" defaultValue={s.followUpDays} onBlur={(e) => updateSettings({ followUpDays: Number(e.target.value) || 7 })} /></Label>
            <div className="flex items-end">
              <Button onClick={() => typeof Notification !== "undefined" && Notification.requestPermission().then((p) => setMsg(`Notifications: ${p}`))}>Enable browser reminders</Button>
            </div>
          </div>
        </Card>

        <Card title="Calendar import">
          <p className="mb-3 text-sm text-muted">In Google Calendar: Settings → Import & export → Export, unzip, then choose the <code>.ics</code> file. Interview events are detected automatically.</p>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-line px-3 py-1.5 text-sm hover:bg-surface-2">
            <Upload size={14} /> Choose .ics file
            <input type="file" accept=".ics,text/calendar" className="hidden" onChange={(e) => e.target.files?.[0] && importIcs(e.target.files[0])} />
          </label>
          <div className="mt-2 text-xs text-muted">{db.events.length} events stored</div>
        </Card>

        <Card title="Integrations" className="lg:col-span-2">
          <div className="divide-y divide-line">
            {INTEGRATIONS.map((i) => (
              <div key={i.name} className="flex items-start gap-3 py-2">
                <div className="w-40 text-sm font-medium">{i.name}</div>
                <Badge tone={i.status === "working" ? "success" : i.status === "partial" ? "warn" : "neutral"}>{i.status === "working" ? "Working" : i.status === "partial" ? "Partial" : "Planned"}</Badge>
                <div className="flex-1 text-sm text-muted">{i.detail}</div>
              </div>
            ))}
          </div>
          <div className="mt-4 rounded-xl bg-surface-2 p-4 text-sm text-ink-2">
            <div className="mb-1 font-medium">Install the Chrome extension</div>
            <ol className="list-inside list-decimal space-y-0.5">
              <li>Open <code>chrome://extensions</code> and enable <b>Developer mode</b>.</li>
              <li>Click <b>Load unpacked</b> and choose the <code>extension</code> folder inside the Daymark project.</li>
              <li>Pin <b>Daymark</b>. Use its popup to pause tracking, exclude sites, or capture the current page.</li>
            </ol>
          </div>
        </Card>

        <Card title="Privacy">
          <label className="flex items-center gap-2 text-sm text-ink-2">
            <input type="checkbox" checked={s.storePageTitles} onChange={(e) => updateSettings({ storePageTitles: e.target.checked })} />
            Store page titles from browser tracking (domains are always stored)
          </label>
          <p className="mt-2 text-xs text-muted">Browsing activity is kept for 90 days. The AI assistant only receives aggregated numbers and task/goal titles — never page titles, notes or emails.</p>
          <Button variant="danger" className="mt-3" onClick={() => confirm("Delete all browser activity?") && remove("activity", db.activity.map((a) => a.id))}>Delete browsing history ({db.activity.length} entries)</Button>
        </Card>

        <Card title="Your data">
          <div className="flex flex-wrap gap-2">
            <Button onClick={exportData}><Download size={14} /> Export JSON</Button>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-sm font-medium text-ink-2 hover:bg-surface-2">
              <Upload size={14} /> Import JSON
              <input type="file" accept="application/json" className="hidden" onChange={(e) => e.target.files?.[0] && importData(e.target.files[0])} />
            </label>
            <Button variant="danger" onClick={() => reset("seed")}>Reset to starter</Button>
            <Button variant="danger" onClick={() => reset("empty")}>Delete everything</Button>
          </div>
          <p className="mt-3 text-xs text-muted">
            {me?.cloud ? "Data lives in your Supabase project (database + private file storage), reachable only after signing in. Export regularly for an offline copy." : <>Data lives in <code>data/daymark.json</code> in the project folder. Back it up, or export regularly.</>}
          </p>
        </Card>
      </div>
    </>
  );
}
