import type { NextRequest } from "next/server";
import { mutate } from "@/lib/server/store";
import { COLLECTIONS, type Collection } from "@/lib/types";

function resolve(name: string): Collection | null {
  return (COLLECTIONS as string[]).includes(name) ? (name as Collection) : null;
}

/** Upsert one item or an array of items by id. */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/items/[collection]">) {
  const collection = resolve((await ctx.params).collection);
  if (!collection) return Response.json({ error: "Unknown collection" }, { status: 404 });
  const body = await request.json();
  const items: { id: string }[] = Array.isArray(body) ? body : [body];
  if (items.some((i) => !i || typeof i.id !== "string")) {
    return Response.json({ error: "Each item needs an id" }, { status: 400 });
  }
  await mutate((db) => {
    const list = db[collection] as { id: string }[];
    for (const item of items) {
      const idx = list.findIndex((x) => x.id === item.id);
      if (idx >= 0) list[idx] = item;
      else list.push(item);
    }
  });
  return Response.json({ ok: true });
}

export async function DELETE(request: NextRequest, ctx: RouteContext<"/api/items/[collection]">) {
  const collection = resolve((await ctx.params).collection);
  if (!collection) return Response.json({ error: "Unknown collection" }, { status: 404 });
  const ids = new Set(request.nextUrl.searchParams.getAll("id"));
  await mutate((db) => {
    (db[collection] as { id: string }[]) = (db[collection] as { id: string }[]).filter((x) => !ids.has(x.id));
  });
  return Response.json({ ok: true });
}
