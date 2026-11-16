import { execFile } from "node:child_process";
import { splitUrl } from "../reminders";
import { mutate, readDB } from "./store";

const APP_ID = "{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe";

/** Title, body and launch URL go through environment variables so they are never parsed as script. */
const TOAST_SCRIPT = `
$e = [System.Security.SecurityElement]
$xml = '<toast activationType="protocol" launch="' + $e::Escape($env:DM_URL) + '" scenario="reminder"><visual><binding template="ToastGeneric"><text>' + $e::Escape($env:DM_TITLE) + '</text><text>' + $e::Escape($env:DM_BODY) + '</text></binding></visual><actions><action content="Open plan" activationType="protocol" arguments="' + $e::Escape($env:DM_URL) + '"/><action content="Dismiss" activationType="system" arguments="dismiss"/></actions></toast>'
[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] > $null
[Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] > $null
$doc = New-Object Windows.Data.Xml.Dom.XmlDocument
$doc.LoadXml($xml)
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($env:DM_APP).Show([Windows.UI.Notifications.ToastNotification]::new($doc))
`;

function showToast(title: string, body: string, url: string): Promise<boolean> {
  if (process.platform !== "win32") return Promise.resolve(false);
  return new Promise((resolve) => {
    execFile(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", TOAST_SCRIPT],
      { env: { ...process.env, DM_TITLE: title, DM_BODY: body, DM_URL: url, DM_APP: APP_ID }, windowsHide: true, timeout: 15_000 },
      (err) => {
        if (err) console.warn("[daymark] reminder toast failed:", err.message);
        resolve(!err);
      },
    );
  });
}

/**
 * Backup for when the Daymark window is closed: the open app sends reminders itself within ~20s,
 * so anything still unsent after the grace period is delivered as a Windows notification.
 */
export async function sendMissedReminders(port: string) {
  const now = Date.now();
  const db = await readDB();
  const due = db.tasks.filter((t) => {
    if (!t.remindAt || t.remindedAt || t.status === "done") return false;
    const late = now - Date.parse(t.remindAt);
    return late > 75_000 && late < 12 * 3600_000;
  });
  if (!due.length) return;
  const sent: string[] = [];
  for (const t of due) {
    const title = t.url ? t.title : splitUrl(t.title).title;
    const body = [t.date && `Planned for ${new Date(`${t.date}T00:00`).toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" })}`, t.estimateMin && `${t.estimateMin} min`].filter(Boolean).join(" · ") || "From your Daymark plan";
    if (await showToast(`Reminder: ${title}`, body, `http://127.0.0.1:${port}/plan`)) sent.push(t.id);
  }
  if (!sent.length) return;
  const at = new Date().toISOString();
  await mutate((db) => {
    for (const t of db.tasks) if (sent.includes(t.id) && !t.remindedAt) t.remindedAt = at;
  });
}
