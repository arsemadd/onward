import { connection } from "next/server";
import { handleCallback, syncAll } from "@/lib/server/google";
import { appOrigin } from "@/lib/server/http";

export async function GET(request: Request) {
  await connection();
  const url = new URL(request.url);
  const back = (q: string) => Response.redirect(`${appOrigin(request)}/settings?${q}`, 302);
  const error = url.searchParams.get("error");
  if (error) return back(`google_error=${encodeURIComponent(error === "access_denied" ? "Access was not granted." : error)}`);
  try {
    await handleCallback(url.searchParams.get("code") ?? "", url.searchParams.get("state") ?? "");
  } catch (err) {
    return back(`google_error=${encodeURIComponent((err as Error).message)}`);
  }
  syncAll().catch(() => undefined);
  return back("google=connected");
}
