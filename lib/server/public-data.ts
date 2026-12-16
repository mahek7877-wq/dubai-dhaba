import "server-only";
import { createInitialState, normalizeState } from "../config";
import type { MenuItem, Settings } from "../types";

export interface PublicData {
  settings: Settings;
  menu: MenuItem[];
  updatedAt: number;
}

/**
 * Live menu & restaurant details for server-rendered, search-engine-friendly pages.
 * Cached and refreshed every 10 minutes (ISR), so Google always sees current dishes & prices
 * without slowing down customers. Falls back to the built-in defaults if the DB is unreachable.
 */
export async function getPublicData(): Promise<PublicData> {
  const url = (process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim().replace(/\/+$/, "");
  const key = (process.env.SUPABASE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim();
  if (url && key) {
    try {
      const headers: Record<string, string> = { apikey: key, "Content-Type": "application/json" };
      if (key.startsWith("eyJ")) headers.Authorization = `Bearer ${key}`;
      const res = await fetch(`${url}/rest/v1/rpc/dd_public_view`, {
        method: "POST",
        headers,
        body: JSON.stringify({ p_table: null, p_orders: [], p_bookings: [] }),
        next: { revalidate: 600, tags: ["public-state"] },
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) {
        const raw = await res.json();
        if (raw && Array.isArray(raw.menu)) {
          const s = normalizeState(raw);
          return { settings: s.settings, menu: s.menu, updatedAt: s.updatedAt };
        }
      }
    } catch {
      // fall through to defaults
    }
  }
  const s = createInitialState();
  return { settings: s.settings, menu: s.menu, updatedAt: s.updatedAt };
}
