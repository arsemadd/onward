import { connection } from "next/server";
import { disconnect, setConfig, status } from "@/lib/server/google";
import { isSameOrigin } from "@/lib/server/http";

export async function GET() {
  await connection();
  return Response.json(await status());
}

export async function POST(request: Request) {
  if (!isSameOrigin(request) || !request.headers.get("content-type")?.includes("application/json")) return Response.json({ error: "Forbidden" }, { status: 403 });
  const { clientId, clientSecret } = (await request.json()) as { clientId?: string; clientSecret?: string };
  if (!clientId?.trim() || !clientSecret?.trim()) return Response.json({ error: "Client ID and secret are both required." }, { status: 400 });
  await setConfig(clientId, clientSecret);
  return Response.json(await status());
}

export async function DELETE(request: Request) {
  if (!isSameOrigin(request)) return Response.json({ error: "Forbidden" }, { status: 403 });
  await disconnect();
  return Response.json(await status());
}
