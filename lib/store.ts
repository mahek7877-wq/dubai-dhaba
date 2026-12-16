"use client";

import { useEffect, useState } from "react";
import type { DataAdapter } from "./db/adapter";
import { LocalBroadcastAdapter } from "./db/local-adapter";
import { RemoteApiAdapter } from "./db/remote-adapter";
import type { AppState } from "./types";

let adapter: DataAdapter | null = null;
let ready: Promise<AppState> | null = null;

/** true when the shared Supabase database is configured (real restaurant use). */
export function isRemote(): boolean {
  return process.env.NEXT_PUBLIC_DATA_ADAPTER !== "local" && Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

export function getAdapter(): DataAdapter {
  if (!adapter) adapter = isRemote() ? new RemoteApiAdapter() : new LocalBroadcastAdapter();
  return adapter;
}

function ensureReady(): Promise<AppState> {
  if (!ready) ready = getAdapter().init();
  return ready;
}

/** Live, cross-tab-synced app state. Returns null until loaded on the client. */
export function useAppState(): AppState | null {
  const [state, setState] = useState<AppState | null>(null);
  useEffect(() => {
    let alive = true;
    const a = getAdapter();
    const unsub = a.subscribe((s) => alive && setState(s));
    ensureReady().then(() => alive && setState(a.snapshot()));
    return () => {
      alive = false;
      unsub();
    };
  }, []);
  return state;
}

/** Ticking clock for timers & countdowns. */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

/** Local demo mode only — with the database, changes go through /api/op (see lib/actions.ts). */
export async function commit<T>(recipe: (draft: AppState) => T): Promise<T> {
  if (isRemote()) throw new Error("Direct writes are disabled; use /api/op.");
  await ensureReady();
  return getAdapter().apply(recipe);
}
