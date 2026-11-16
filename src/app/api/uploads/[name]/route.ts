import { promises as fs } from "fs";
import path from "path";
import { connection } from "next/server";
import { DATA_DIR } from "@/lib/server/store";

const MIME: Record<string, string> = { png: "image/png", jpg: "image/jpeg", gif: "image/gif", webp: "image/webp" };

export async function GET(_request: Request, ctx: RouteContext<"/api/uploads/[name]">) {
  await connection();
  const { name } = await ctx.params;
  const m = name.match(/^([0-9a-f-]{36})\.(png|jpg|gif|webp)$/);
  if (!m) return new Response("Not found", { status: 404 });
  try {
    const data = await fs.readFile(/*turbopackIgnore: true*/ path.join(DATA_DIR, "uploads", name));
    return new Response(new Uint8Array(data), { headers: { "Content-Type": MIME[m[2]], "Cache-Control": "private, max-age=31536000, immutable" } });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
