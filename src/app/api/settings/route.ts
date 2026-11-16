import { mutate } from "@/lib/server/store";
import type { Settings } from "@/lib/types";

export async function POST(request: Request) {
  const patch = (await request.json()) as Partial<Settings>;
  const settings = await mutate((db) => {
    db.settings = { ...db.settings, ...patch };
    return db.settings;
  });
  return Response.json(settings);
}
