import { connection } from "next/server";
import { authUrl } from "@/lib/server/google";
import { appOrigin } from "@/lib/server/http";

export async function GET(request: Request) {
  await connection();
  const origin = appOrigin(request);
  try {
    return Response.redirect(await authUrl(`${origin}/api/google/callback`), 302);
  } catch (err) {
    return Response.redirect(`${origin}/settings?google_error=${encodeURIComponent((err as Error).message)}`, 302);
  }
}
