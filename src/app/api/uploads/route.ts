import { promises as fs } from "fs";
import path from "path";
import { randomUUID } from "crypto";
import { isSameOrigin } from "@/lib/server/http";
import { DATA_DIR } from "@/lib/server/store";

const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
const IMAGE_TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp" };
const MEDIA_TYPES: Record<string, string> = { "video/webm": "webm", "video/mp4": "mp4", "video/quicktime": "mov", "audio/webm": "weba", "audio/ogg": "ogg", "audio/mpeg": "mp3", "audio/mp4": "m4a", "audio/wav": "wav", "audio/x-wav": "wav" };
const MAX_IMAGE = 15 * 1024 * 1024;
const MAX_MEDIA = 500 * 1024 * 1024;

/** Saves an image, video or audio recording attached to a note or interview answer; returns the URL to embed. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return Response.json({ error: "Forbidden" }, { status: 403 });
  const file = (await request.formData()).get("file");
  if (!(file instanceof File)) return Response.json({ error: "No file" }, { status: 400 });
  const type = file.type.split(";")[0].trim().toLowerCase();
  const ext = IMAGE_TYPES[type] ?? MEDIA_TYPES[type];
  if (!ext) return Response.json({ error: "Supported: PNG, JPEG, GIF, WebP images; MP4, WebM, MOV video; WebM, OGG, MP3, M4A, WAV audio." }, { status: 415 });
  const limit = IMAGE_TYPES[type] ? MAX_IMAGE : MAX_MEDIA;
  if (file.size > limit) return Response.json({ error: `Files of this type must be under ${limit / 1024 / 1024} MB.` }, { status: 413 });
  const name = `${randomUUID()}.${ext}`;
  await fs.mkdir(/*turbopackIgnore: true*/ UPLOAD_DIR, { recursive: true });
  await fs.writeFile(/*turbopackIgnore: true*/ path.join(UPLOAD_DIR, name), Buffer.from(await file.arrayBuffer()));
  return Response.json({ url: `/api/uploads/${name}` });
}
