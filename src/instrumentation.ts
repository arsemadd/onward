export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.VERCEL) return;
  const { isConnected, syncAll } = await import("./lib/server/google");
  const { sendMissedReminders } = await import("./lib/server/notify");
  const tick = async () => {
    if (await isConnected()) await syncAll().catch((err) => console.warn("[daymark] Google sync failed:", (err as Error).message));
  };
  setTimeout(tick, 20_000);
  setInterval(tick, 15 * 60_000);
  const port = process.env.PORT ?? "8787";
  setInterval(() => void sendMissedReminders(port).catch((err) => console.warn("[daymark] reminders failed:", (err as Error).message)), 60_000);
}
