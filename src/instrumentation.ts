export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { isConnected, syncAll } = await import("./lib/server/google");
  const tick = async () => {
    if (await isConnected()) await syncAll().catch((err) => console.warn("[daymark] Google sync failed:", (err as Error).message));
  };
  setTimeout(tick, 20_000);
  setInterval(tick, 15 * 60_000);
}
