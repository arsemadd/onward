import { connection } from "next/server";
import { readDB, replaceDB } from "@/lib/server/store";
import { emptyDB, seedDB } from "@/lib/seed";
import type { DB } from "@/lib/types";

export async function GET() {
  await connection();
  return Response.json(await readDB());
}

/** Import a full export, or reset with ?reset=empty|seed. */
export async function POST(request: Request) {
  const reset = new URL(request.url).searchParams.get("reset");
  if (reset === "empty") return Response.json(await replaceDB(emptyDB()));
  if (reset === "seed") return Response.json(await replaceDB(seedDB()));
  const body = (await request.json()) as Partial<DB>;
  if (!body || typeof body !== "object" || !Array.isArray(body.goals)) {
    return Response.json({ error: "Not a Daymark export" }, { status: 400 });
  }
  return Response.json(await replaceDB(body));
}
