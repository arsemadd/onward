import { promises as fs } from "fs";
import path from "path";
import { randomUUID } from "crypto";
import { isSameOrigin } from "@/lib/server/http";
import { DATA_DIR } from "@/lib/server/store";

const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
const TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp" };
const MAX_BYTES = 15 * 1024 * 1024;

/** Saves an image pasted or attached in a note; returns the URL to embed. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return Response.json({ error: "Forbidden" }, { status: 403 });
  const file = (await request.formData()).get("file");
  if (!(file instanceof File)) return Response.json({ error: "No file" }, { status: 400 });
  const ext = TYPES[file.type];
  if (!ext) return Response.json({ error: "Only PNG, JPEG, GIF and WebP images are supported." }, { status: 415 });
  if (file.size > MAX_BYTES) return Response.json({ error: "Images must be under 15 MB." }, { status: 413 });
  const name = `${randomUUID()}.${ext}`;
  await fs.mkdir(/*turbopackIgnore: true*/ UPLOAD_DIR, { recursive: true });
  await fs.writeFile(/*turbopackIgnore: true*/ path.join(UPLOAD_DIR, name), Buffer.from(await file.arrayBuffer()));
  return Response.json({ url: `/api/uploads/${name}` });
}
