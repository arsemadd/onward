import { connection } from "next/server";
import { authEnabled, SESSION_COOKIE, sessionEmail } from "@/lib/server/auth";
import { cloudEnabled } from "@/lib/server/cloud";

export async function GET(request: Request) {
  await connection();
  const cookie = request.headers.get("cookie")?.match(new RegExp(`(?:^|; )${SESSION_COOKIE}=([^;]+)`))?.[1];
  return Response.json({ auth: authEnabled, cloud: cloudEnabled, email: authEnabled ? await sessionEmail(cookie) : null });
}
