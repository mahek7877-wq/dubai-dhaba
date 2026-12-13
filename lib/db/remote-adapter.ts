import type { AppState } from "../types";
import { cloneState, type DataAdapter, type Recipe } from "./adapter";
import { createInitialState } from "../config";

const CHANNEL_NAME = "dubai-dhaba:sync";
const POLL_MS = 2000;

interface StateResponse {
  state: AppState | null;
}

/**
 * Server adapter for multi-device production use (PostgreSQL / Supabase on your VPS).
 * Talks to /api/state, which stores the state with optimistic concurrency:
 * a write is accepted only if it is based on the latest version, otherwise the
 * server returns 409 with the newest state and the recipe is re-applied on top of it.
 * Other devices pick up changes by polling (every 2s) and instantly across tabs via BroadcastChannel.
 */
export class RemoteApiAdapter implements DataAdapter {
  readonly name = "remote-api";
  private cache: AppState = createInitialState();
  private listeners = new Set<(s: AppState) => void>();
  private channel: BroadcastChannel | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly endpoint = "/api/state") {
    if (typeof window !== "undefined" && "BroadcastChannel" in window) {
      this.channel = new BroadcastChannel(CHANNEL_NAME);
      this.channel.addEventListener("message", () => void this.refresh());
    }
  }

  async init(): Promise<AppState> {
    await this.refresh(true);
    if (!this.timer && typeof window !== "undefined") {
      this.timer = setInterval(() => void this.refresh(), POLL_MS);
    }
    return this.cache;
  }

  snapshot(): AppState {
    return this.cache;
  }

  async apply<T>(recipe: Recipe<T>): Promise<T> {
    for (let attempt = 0; attempt < 5; attempt++) {
      const base = this.cache;
      const draft = cloneState(base);
      const result = recipe(draft);
      draft.updatedAt = Math.max(Date.now(), base.updatedAt + 1);
      const res = await fetch(this.endpoint, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expectedUpdatedAt: base.updatedAt, state: draft }),
      });
      if (res.ok) {
        this.setCache(draft);
        this.channel?.postMessage({ type: "state-changed", at: draft.updatedAt });
        return result;
      }
      if (res.status === 409) {
        const body = (await res.json()) as StateResponse;
        if (body.state) this.setCache(body.state);
        continue;
      }
      throw new Error(`Save failed (${res.status}). Please check your connection.`);
    }
    throw new Error("Too many simultaneous updates. Please try again.");
  }

  subscribe(listener: (state: AppState) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private async refresh(initial = false) {
    try {
      const res = await fetch(this.endpoint, { cache: "no-store" });
      if (!res.ok) return;
      const body = (await res.json()) as StateResponse;
      if (body.state) {
        if (initial || body.state.updatedAt !== this.cache.updatedAt) this.setCache(body.state);
      } else if (initial) {
        // Empty database: seed it with the default menu & settings.
        const seed = createInitialState();
        const put = await fetch(this.endpoint, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ expectedUpdatedAt: null, state: seed }),
        });
        if (put.ok) this.setCache(seed);
      }
    } catch {
      // Offline — keep showing the last known state; polling will recover.
    }
  }

  private setCache(s: AppState) {
    this.cache = s;
    this.listeners.forEach((l) => l(s));
  }
}
