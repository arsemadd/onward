import { execFile } from "node:child_process";
import { dueReminders, reminderMessage } from "../reminders";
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
  const { tasks, apps } = dueReminders(await readDB(), Date.now(), 75_000, 12 * 3600_000);
  const sent = new Set<string>();
  const items = [...tasks.map((task) => ({ id: task.id, msg: reminderMessage({ task }) })), ...apps.map((app) => ({ id: app.id, msg: reminderMessage({ app }) }))];
  for (const { id, msg } of items) {
    if (await showToast(msg.title, msg.body, `http://127.0.0.1:${port}${msg.href}`)) sent.add(id);
  }
  if (!sent.size) return;
  const at = new Date().toISOString();
  await mutate((db) => {
    for (const x of [...db.tasks, ...db.applications]) if (sent.has(x.id) && !x.remindedAt) x.remindedAt = at;
  });
}
