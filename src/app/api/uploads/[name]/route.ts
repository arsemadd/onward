import { createReadStream, promises as fs } from "fs";
import path from "path";
import { Readable } from "stream";
import { connection } from "next/server";
import { DATA_DIR } from "@/lib/server/store";

const MIME: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  webm: "video/webm",
  mp4: "video/mp4",
  mov: "video/quicktime",
  weba: "audio/webm",
  ogg: "audio/ogg",
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  wav: "audio/wav",
};

/** Serves uploads; video and audio support Range requests so the player can seek. */
export async function GET(request: Request, ctx: RouteContext<"/api/uploads/[name]">) {
  await connection();
  const { name } = await ctx.params;
  const m = name.match(/^([0-9a-f-]{36})\.(png|jpg|gif|webp|webm|mp4|mov|weba|ogg|mp3|m4a|wav)$/);
  if (!m) return new Response("Not found", { status: 404 });
  const file = path.join(DATA_DIR, "uploads", name);
  let size: number;
  try {
    size = (await fs.stat(/*turbopackIgnore: true*/ file)).size;
  } catch {
    return new Response("Not found", { status: 404 });
  }
  const headers: Record<string, string> = { "Content-Type": MIME[m[2]], "Cache-Control": "private, max-age=31536000, immutable", "Accept-Ranges": "bytes" };
  const range = request.headers.get("range")?.match(/^bytes=(\d*)-(\d*)$/);
  if (range && (range[1] || range[2])) {
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start >= size || start > end) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    const stream = Readable.toWeb(createReadStream(/*turbopackIgnore: true*/ file, { start, end })) as ReadableStream;
    return new Response(stream, { status: 206, headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) } });
  }
  const stream = Readable.toWeb(createReadStream(/*turbopackIgnore: true*/ file)) as ReadableStream;
  return new Response(stream, { headers: { ...headers, "Content-Length": String(size) } });
}
