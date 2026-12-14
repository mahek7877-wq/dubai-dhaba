import type { AppState } from "../types";
import { cloneState, type DataAdapter, type Recipe } from "./adapter";
import { createInitialState, normalizeState, STATE_VERSION } from "../config";

const STORAGE_KEY = "dubai-dhaba:state:v1";
const CHANNEL_NAME = "dubai-dhaba:sync";

export function parseState(raw: string | null): AppState | null {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as AppState;
    if (!s || s.version !== STATE_VERSION || !Array.isArray(s.menu)) return null;
    return normalizeState(s);
  } catch {
    return null;
  }
}

/** Browser adapter: localStorage for persistence, BroadcastChannel (+ storage event fallback) for live cross-tab sync. */
export class LocalBroadcastAdapter implements DataAdapter {
  readonly name = "local-broadcast";
  private channel: BroadcastChannel | null = null;
  private memory: AppState | null = null;
  private listeners = new Set<(s: AppState) => void>();

  constructor() {
    if (typeof window === "undefined") return;
    if ("BroadcastChannel" in window) {
      this.channel = new BroadcastChannel(CHANNEL_NAME);
      this.channel.addEventListener("message", () => this.emit(this.readStorage()));
    }
    window.addEventListener("storage", (e) => {
      if (e.key === STORAGE_KEY) this.emit(this.readStorage());
    });
  }

  async init(): Promise<AppState> {
    return this.readStorage();
  }

  snapshot(): AppState {
    return this.memory ?? this.readStorage();
  }

  async apply<T>(recipe: Recipe<T>): Promise<T> {
    // Always start from what is in storage right now — another tab may have just written.
    const draft = cloneState(this.readStorage());
    const result = recipe(draft);
    draft.updatedAt = Date.now();
    this.memory = draft;
    this.persist(draft);
    this.channel?.postMessage({ type: "state-changed", at: draft.updatedAt });
    this.emit(draft);
    return result;
  }

  subscribe(listener: (state: AppState) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(s: AppState) {
    this.listeners.forEach((l) => l(s));
  }

  private readStorage(): AppState {
    if (typeof window === "undefined") return createInitialState();
    let s: AppState | null = null;
    try {
      s = parseState(window.localStorage.getItem(STORAGE_KEY));
    } catch {
      s = this.memory;
    }
    if (!s) {
      s = this.memory ?? createInitialState();
      this.persist(s);
    }
    this.memory = s;
    return s;
  }

  private persist(s: AppState) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
    } catch {
      // Storage full or blocked (private mode) — keep running from memory.
    }
  }
}
