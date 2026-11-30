import { promises as fs } from "fs";
import path from "path";
import { randomUUID } from "crypto";
import { cloudEnabled, putObject, signedUploadUrl } from "@/lib/server/cloud";
import { isSameOrigin } from "@/lib/server/http";
import { DATA_DIR } from "@/lib/server/store";

const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
const IMAGE_TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp" };
const MEDIA_TYPES: Record<string, string> = { "video/webm": "webm", "video/mp4": "mp4", "video/quicktime": "mov", "audio/webm": "weba", "audio/ogg": "ogg", "audio/mpeg": "mp3", "audio/mp4": "m4a", "audio/wav": "wav", "audio/x-wav": "wav" };
const DOC_TYPES: Record<string, string> = { "application/pdf": "pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx", "application/msword": "doc" };
const DOC_EXTS: Record<string, string> = { pdf: "pdf", docx: "docx", doc: "doc" };
/** Leading bytes each document type must start with, so a renamed file can't pass as a resume. */
const DOC_MAGIC: Record<string, number[]> = { pdf: [0x25, 0x50, 0x44, 0x46], docx: [0x50, 0x4b, 0x03, 0x04], doc: [0xd0, 0xcf, 0x11, 0xe0] };
const MAX_IMAGE = 15 * 1024 * 1024;
const MAX_DOC = 10 * 1024 * 1024;
const MAX_MEDIA = 500 * 1024 * 1024;
const UNSUPPORTED = "Supported: PDF and Word documents; PNG, JPEG, GIF, WebP images; MP4, WebM, MOV video; WebM, OGG, MP3, M4A, WAV audio.";

function classify(rawType: string, filename: string) {
  const type = rawType.split(";")[0].trim().toLowerCase();
  const docExt = DOC_TYPES[type] ?? (type === "" || type === "application/octet-stream" ? DOC_EXTS[filename.split(".").pop()?.toLowerCase() ?? ""] : undefined);
  const ext = IMAGE_TYPES[type] ?? MEDIA_TYPES[type] ?? docExt;
  const limit = IMAGE_TYPES[type] ? MAX_IMAGE : docExt ? MAX_DOC : MAX_MEDIA;
  const contentType = docExt ? Object.keys(DOC_TYPES).find((k) => DOC_TYPES[k] === docExt)! : type;
  return { ext, docExt, limit, contentType };
}

/**
 * Saves an image, recording or resume document; returns the URL to embed or link.
 * JSON body `{ type, size, name }` instead asks for a direct-to-storage upload URL (deployed, large media only).
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return Response.json({ error: "Forbidden" }, { status: 403 });

  if (request.headers.get("content-type")?.includes("application/json")) {
    const { type = "", size = 0, name: filename = "" } = (await request.json()) as { type?: string; size?: number; name?: string };
    const { ext, docExt, limit } = classify(type, filename);
    if (!ext) return Response.json({ error: UNSUPPORTED }, { status: 415 });
    if (size > limit) return Response.json({ error: `Files of this type must be under ${limit / 1024 / 1024} MB.` }, { status: 413 });
    if (!cloudEnabled) return Response.json({ direct: false });
    if (docExt) return Response.json({ error: "Documents must be under 4 MB here. Export a smaller PDF and try again." }, { status: 413 });
    const name = `${randomUUID()}.${ext}`;
    return Response.json({ direct: true, uploadUrl: await signedUploadUrl(name), url: `/api/uploads/${name}` });
  }

  const file = (await request.formData()).get("file");
  if (!(file instanceof File)) return Response.json({ error: "No file" }, { status: 400 });
  const { ext, docExt, limit, contentType } = classify(file.type, file.name);
  if (!ext) return Response.json({ error: UNSUPPORTED }, { status: 415 });
  if (file.size > limit) return Response.json({ error: `Files of this type must be under ${limit / 1024 / 1024} MB.` }, { status: 413 });
  const bytes = Buffer.from(await file.arrayBuffer());
  if (docExt && !DOC_MAGIC[docExt].every((b, i) => bytes[i] === b)) return Response.json({ error: "That file doesn't look like a valid PDF or Word document." }, { status: 415 });
  const name = `${randomUUID()}.${ext}`;
  if (cloudEnabled) {
    await putObject(name, bytes, contentType);
  } else {
    await fs.mkdir(/*turbopackIgnore: true*/ UPLOAD_DIR, { recursive: true });
    await fs.writeFile(/*turbopackIgnore: true*/ path.join(UPLOAD_DIR, name), bytes);
  }
  return Response.json({ url: `/api/uploads/${name}` });
}
