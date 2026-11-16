import { syncAll } from "@/lib/server/google";
import { isSameOrigin } from "@/lib/server/http";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return Response.json({ error: "Forbidden" }, { status: 403 });
  try {
    return Response.json(await syncAll());
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 400 });
  }
}
