import type { AppState } from "../types";
import { cloneState, type DataAdapter, type Recipe } from "./adapter";
import { createInitialState, normalizeState } from "../config";

const CHANNEL_NAME = "dubai-dhaba:sync";
const POLL_MS = 2000;
const HIDDEN_POLL_MS = 10000;

type SaveResult = { ok: true } | { ok: false; state: AppState | null } | { ok: false; error: string };

/** How the browser reaches the shared state. */
interface Transport {
  get(): Promise<AppState | null>;
  /** Cheap check: the latest updatedAt, or undefined if the transport can't tell. */
  version?(): Promise<number | null>;
  save(next: AppState, expectedUpdatedAt: number | null): Promise<SaveResult>;
}

/** Via this app's own /api/state route (PostgreSQL / Supabase configured on the server). */
class ApiTransport implements Transport {
  constructor(private endpoint: string) {}
  async get() {
    const res = await fetch(this.endpoint, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return ((await res.json()) as { state: AppState | null }).state;
  }
  async save(next: AppState, expectedUpdatedAt: number | null): Promise<SaveResult> {
    const res = await fetch(this.endpoint, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ expectedUpdatedAt, state: next }),
    });
    if (res.ok) return { ok: true };
    if (res.status === 409) return { ok: false, state: ((await res.json()) as { state: AppState | null }).state };
    return { ok: false, error: `HTTP ${res.status}` };
  }
}

/** Directly to Supabase's REST API with the public (publishable/anon) key — no serverless calls needed. */
class SupabaseTransport implements Transport {
  constructor(private url: string, private key: string) {}
  private async rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
    const headers: Record<string, string> = { apikey: this.key, "Content-Type": "application/json" };
    if (this.key.startsWith("eyJ")) headers.Authorization = `Bearer ${this.key}`;
    const res = await fetch(`${this.url}/rest/v1/rpc/${fn}`, { method: "POST", headers, body: JSON.stringify(args), cache: "no-store" });
    if (!res.ok) throw new Error(`Supabase ${fn} HTTP ${res.status}`);
    return (await res.json()) as T;
  }
  async get() {
    return (await this.rpc<AppState | null>("dd_get_state", {})) ?? null;
  }
  async version() {
    const v = await this.rpc<number | string | null>("dd_get_version", {});
    return v === null ? null : Number(v);
  }
  async save(next: AppState, expectedUpdatedAt: number | null): Promise<SaveResult> {
    const r = await this.rpc<{ ok: boolean; state?: AppState | null }>("dd_save_state", { new_state: next, expected_updated_at: expectedUpdatedAt });
    return r.ok ? { ok: true } : { ok: false, state: r.state ?? null };
  }
}

export function createTransport(): Transport {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim().replace(/\/+$/, "");
  const key = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim();
  return url && key ? new SupabaseTransport(url, key) : new ApiTransport("/api/state");
}

/**
 * Multi-device adapter for real restaurant use. Every phone, the kitchen tablet and the
 * admin PC share one state stored in Supabase / PostgreSQL. Writes use optimistic concurrency:
 * if another device saved first, the recipe is re-applied on top of the newest state, so
 * simultaneous orders never overwrite each other. Changes arrive by polling (2s, 10s when the
 * tab is hidden) and instantly across tabs of the same browser via BroadcastChannel.
 */
export class RemoteApiAdapter implements DataAdapter {
  readonly name = "remote";
  private cache: AppState = createInitialState();
  private listeners = new Set<(s: AppState) => void>();
  private channel: BroadcastChannel | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private transport: Transport;

  constructor(transport?: Transport) {
    this.transport = transport ?? createTransport();
    if (typeof window !== "undefined" && "BroadcastChannel" in window) {
      this.channel = new BroadcastChannel(CHANNEL_NAME);
      this.channel.addEventListener("message", () => void this.refresh());
    }
  }

  async init(): Promise<AppState> {
    await this.refresh(true);
    if (typeof window !== "undefined" && !this.timer) {
      const loop = async () => {
        await this.refresh();
        this.timer = setTimeout(loop, document.hidden ? HIDDEN_POLL_MS : POLL_MS);
      };
      this.timer = setTimeout(loop, POLL_MS);
      document.addEventListener("visibilitychange", () => {
        if (!document.hidden) void this.refresh();
      });
    }
    return this.cache;
  }

  snapshot(): AppState {
    return this.cache;
  }

  async apply<T>(recipe: Recipe<T>): Promise<T> {
    for (let attempt = 0; attempt < 6; attempt++) {
      const base = this.cache;
      const draft = cloneState(base);
      const result = recipe(draft);
      draft.updatedAt = Math.max(Date.now(), base.updatedAt + 1);
      const r = await this.transport.save(draft, this.loaded ? base.updatedAt : null);
      if (r.ok) {
        this.loaded = true;
        this.setCache(draft);
        this.channel?.postMessage({ type: "state-changed", at: draft.updatedAt });
        return result;
      }
      if ("state" in r) {
        if (r.state) {
          this.loaded = true;
          this.setCache(r.state);
        }
        continue;
      }
      throw new Error(`Couldn't save (${r.error}). Please check your internet connection.`);
    }
    throw new Error("Too many simultaneous updates. Please try again.");
  }

  subscribe(listener: (state: AppState) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** true once we know a row exists in the database (so saves must carry the expected version). */
  private loaded = false;

  private async refresh(initial = false) {
    try {
      if (!initial && this.loaded && this.transport.version) {
        const v = await this.transport.version().catch(() => null);
        if (v !== null && v === this.cache.updatedAt) return; // nothing changed — skip the full download
      }
      const s = await this.transport.get();
      if (s) {
        this.loaded = true;
        if (initial || s.updatedAt !== this.cache.updatedAt) this.setCache(s);
      } else if (initial) {
        // Empty database: seed it with the default menu & settings.
        const seed = createInitialState();
        const r = await this.transport.save(seed, null);
        if (r.ok) {
          this.loaded = true;
          this.setCache(seed);
        } else if ("state" in r && r.state) {
          this.loaded = true;
          this.setCache(r.state);
        }
      }
    } catch {
      // Offline — keep showing the last known state; polling will recover.
    }
  }

  private setCache(raw: AppState) {
    const s = normalizeState(raw);
    this.cache = s;
    this.listeners.forEach((l) => l(s));
  }
}
