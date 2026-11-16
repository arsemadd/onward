"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { todayStr } from "@/lib/dates";
import type { Collection, DB, ItemOf, Settings } from "@/lib/types";

interface StoreValue {
  db: DB | null;
  today: string;
  error: string | null;
  refresh: () => Promise<void>;
  upsert: <C extends Collection>(collection: C, item: ItemOf<C> | ItemOf<C>[]) => Promise<void>;
  remove: (collection: Collection, id: string | string[]) => Promise<void>;
  updateSettings: (patch: Partial<Settings>) => Promise<void>;
  replaceAll: (db: DB) => void;
}

const StoreContext = createContext<StoreValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = useState<DB | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [today, setToday] = useState(todayStr());
  const pending = useRef(0);

  const refresh = useCallback(async () => {
    if (pending.current > 0) return;
    try {
      const res = await fetch("/api/db", { cache: "no-store" });
      if (!res.ok) throw new Error(`Failed to load data (${res.status})`);
      setDb(await res.json());
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    const sync = () => {
      setToday(todayStr());
      refresh();
    };
    const first = setTimeout(sync, 0);
    window.addEventListener("focus", sync);
    const t = setInterval(sync, 60_000);
    return () => {
      clearTimeout(first);
      window.removeEventListener("focus", sync);
      clearInterval(t);
    };
  }, [refresh]);

  const send = useCallback(async (url: string, init: RequestInit) => {
    pending.current++;
    try {
      const res = await fetch(url, { ...init, headers: { "Content-Type": "application/json" } });
      if (!res.ok) throw new Error(`Save failed (${res.status})`);
    } catch (e) {
      setError((e as Error).message);
      pending.current--;
      await refresh();
      return;
    }
    pending.current--;
  }, [refresh]);

  const upsert = useCallback<StoreValue["upsert"]>(async (collection, item) => {
    const items = (Array.isArray(item) ? item : [item]) as { id: string }[];
    setDb((prev) => {
      if (!prev) return prev;
      const list = [...(prev[collection] as { id: string }[])];
      for (const it of items) {
        const i = list.findIndex((x) => x.id === it.id);
        if (i >= 0) list[i] = it;
        else list.push(it);
      }
      return { ...prev, [collection]: list };
    });
    await send(`/api/items/${collection}`, { method: "POST", body: JSON.stringify(items) });
  }, [send]);

  const remove = useCallback<StoreValue["remove"]>(async (collection, id) => {
    const ids = Array.isArray(id) ? id : [id];
    setDb((prev) => (prev ? { ...prev, [collection]: (prev[collection] as { id: string }[]).filter((x) => !ids.includes(x.id)) } : prev));
    const qs = ids.map((i) => `id=${encodeURIComponent(i)}`).join("&");
    await send(`/api/items/${collection}?${qs}`, { method: "DELETE" });
  }, [send]);

  const updateSettings = useCallback(async (patch: Partial<Settings>) => {
    setDb((prev) => (prev ? { ...prev, settings: { ...prev.settings, ...patch } } : prev));
    await send("/api/settings", { method: "POST", body: JSON.stringify(patch) });
  }, [send]);

  const value = useMemo(
    () => ({ db, today, error, refresh, upsert, remove, updateSettings, replaceAll: setDb }),
    [db, today, error, refresh, upsert, remove, updateSettings],
  );
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used inside StoreProvider");
  return ctx;
}

/** For pages: guarantees db is loaded. */
export function useDB() {
  const store = useStore();
  return { ...store, db: store.db as DB };
}
