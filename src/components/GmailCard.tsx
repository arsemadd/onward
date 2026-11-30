"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { CalendarDays, CheckCircle2, ExternalLink, Mail, RefreshCw, Unplug } from "lucide-react";
import { useAppUI } from "./AppUI";
import { useStore } from "./StoreProvider";
import { Badge, Button, Card, Empty, Input, Label, StatusPill } from "./ui";

export interface GoogleStatus {
  configured: boolean;
  fromEnv: boolean;
  connected: boolean;
  email?: string;
  connectedAt?: string;
  lastSync?: string;
  lastError?: string;
  log: { id: string; at: string; from: string; subject: string; kind: string; action: string }[];
}

export function useGoogle() {
  const { refresh } = useStore();
  const { toast } = useAppUI();
  const [status, setStatus] = useState<GoogleStatus | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/google", { cache: "no-store" });
    if (res.ok) setStatus(await res.json());
  }, []);

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  const sync = async () => {
    setBusy(true);
    const res = await fetch("/api/google/sync", { method: "POST" });
    const data = await res.json();
    setBusy(false);
    toast(res.ok ? `Synced: ${data.emails} job email update${data.emails === 1 ? "" : "s"}, ${data.events} calendar events` : data.error);
    await Promise.all([load(), refresh()]);
  };

  const saveConfig = async (clientId: string, clientSecret: string) => {
    const res = await fetch("/api/google", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ clientId, clientSecret }) });
    const data = await res.json();
    if (res.ok) setStatus(data);
    else toast(data.error);
    return res.ok;
  };

  const disconnect = async () => {
    if (!confirm("Disconnect Google? Daymark revokes its access and removes synced calendar events. Applications stay.")) return;
    const res = await fetch("/api/google", { method: "DELETE" });
    if (res.ok) setStatus(await res.json());
    await refresh();
    toast("Google disconnected");
  };

  return { status, busy, sync, saveConfig, disconnect };
}

const ago = (iso?: string) => (iso ? new Date(iso).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "never");

/** Career page: what Gmail has detected recently. */
export function GmailCard() {
  const { status, busy, sync } = useGoogle();
  return (
    <Card title="From Gmail" icon={<Mail size={16} />} action={status?.connected && <Button size="sm" variant="ghost" onClick={sync} disabled={busy}><RefreshCw size={13} className={busy ? "animate-spin" : ""} /> Sync</Button>}>
      {!status ? <div className="h-16" /> : !status.connected ? (
        <div className="space-y-3 text-sm text-ink-2">
          <p>Connect Gmail and Daymark reads job-related emails (confirmations, interview invites, rejections, offers) and updates your pipeline automatically.</p>
          <Link href="/settings#google"><Button variant="soft"><Mail size={14} /> Connect Gmail</Button></Link>
        </div>
      ) : status.log.length === 0 ? (
        <Empty>No job emails detected yet. Last checked {ago(status.lastSync)}.</Empty>
      ) : (
        <ul className="space-y-2.5">
          {status.log.slice(0, 5).map((l) => (
            <li key={l.id} className="text-sm">
              <div className="flex items-center gap-2">
                <Badge tone={l.kind === "interview" ? "warm" : l.kind === "rejection" ? "danger" : l.kind === "offer" ? "success" : "info"}>{l.kind}</Badge>
                <span className="truncate text-ink">{l.action}</span>
              </div>
              <div className="mt-0.5 truncate text-xs text-muted">{l.from} · {l.subject}</div>
            </li>
          ))}
          <li className="text-[11px] text-faint">Checked {ago(status.lastSync)} · syncs every 15 minutes</li>
        </ul>
      )}
    </Card>
  );
}

/** Settings page: set up, connect, sync, disconnect. */
export function GoogleSettings() {
  const { status, busy, sync, saveConfig, disconnect } = useGoogle();
  const [clientId, setClientId] = useState("");
  const [secret, setSecret] = useState("");
  const [editing, setEditing] = useState(false);

  if (!status) return <Card title="Gmail & Google Calendar"><div className="h-20" /></Card>;

  return (
    <Card title="Gmail & Google Calendar" icon={<Mail size={16} />} action={status.connected ? <StatusPill tone="success" icon={<CheckCircle2 size={12} />}>Connected</StatusPill> : <StatusPill tone="neutral">Not connected</StatusPill>}>
      <div id="google" className="space-y-4 text-sm">
        {status.connected ? (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <div><div className="text-xs text-muted">Account</div><div className="truncate text-ink">{status.email ?? "Google account"}</div></div>
              <div><div className="text-xs text-muted">Last sync</div><div className="text-ink">{ago(status.lastSync)}</div></div>
              <div><div className="text-xs text-muted">Access</div><div className="text-ink">Read-only · Gmail + Calendar</div></div>
            </div>
            {status.lastError && <p className="rounded-xl bg-danger-soft p-3 text-danger">Last sync failed: {status.lastError}</p>}
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" onClick={sync} disabled={busy}><RefreshCw size={14} className={busy ? "animate-spin" : ""} /> Sync now</Button>
              <Button variant="danger" onClick={disconnect}><Unplug size={14} /> Disconnect</Button>
            </div>
            <p className="text-xs text-muted">
              <CalendarDays size={12} className="mr-1 inline" />Calendar events from the last week to 30 days ahead appear on Today. From Gmail, Daymark only keeps the subject line and sender of job emails it acts on — never message bodies.
            </p>
          </>
        ) : !status.configured || editing ? (
          <>
            <ol className="list-decimal space-y-1.5 pl-5 text-ink-2">
              <li>Open <a className="text-accent hover:underline" href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noreferrer">Google Cloud Console → Credentials <ExternalLink size={11} className="inline" /></a> (create a project if asked).</li>
              <li>Enable the <b>Gmail API</b> and <b>Google Calendar API</b> under “APIs & Services → Library”.</li>
              <li>On the OAuth consent screen choose <b>External</b>, and add your own Gmail address as a <b>test user</b>.</li>
              <li>Create credentials → <b>OAuth client ID</b> → application type <b>Desktop app</b> (for the live site use <b>Web application</b> and set it in Vercel instead). Paste the ID and secret below.</li>
            </ol>
            <div className="grid gap-3 sm:grid-cols-2">
              <Label text="Client ID"><Input value={clientId} onChange={(e) => setClientId(e.target.value)} placeholder="…apps.googleusercontent.com" /></Label>
              <Label text="Client secret"><Input type="password" value={secret} onChange={(e) => setSecret(e.target.value)} placeholder="GOCSPX-…" /></Label>
            </div>
            <div className="flex gap-2">
              <Button variant="primary" disabled={!clientId || !secret} onClick={async () => { if (await saveConfig(clientId, secret)) { setEditing(false); setSecret(""); } }}>Save</Button>
              {editing && <Button variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>}
            </div>
            <p className="text-xs text-muted">The client stays on this PC (in Daymark&rsquo;s data folder). Your Google password is never seen by Daymark.</p>
          </>
        ) : (
          <>
            <p className="text-ink-2">Your OAuth client is set up. Sign in with Google to grant read-only access to Gmail and Calendar.</p>
            <div className="flex flex-wrap gap-2">
              <a href="/api/google/auth"><Button variant="primary"><Mail size={14} /> Connect Google account</Button></a>
              {!status.fromEnv && <Button variant="ghost" onClick={() => setEditing(true)}>Change client</Button>}
            </div>
          </>
        )}
      </div>
    </Card>
  );
}
