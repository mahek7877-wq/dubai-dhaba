import type { AppState } from "../types";
import { cloneState, type DataAdapter, type Recipe } from "./adapter";
import { createInitialState, normalizeState } from "../config";

const CHANNEL_NAME = "dubai-dhaba:sync";
const POLL_MS = 2000;
const HIDDEN_POLL_MS = 10000;
const TOKEN_KEY = "dubai-dhaba:view-key";
const MINE_KEY = "dubai-dhaba:my-online";

/** Pages that show restaurant-wide data (they are PIN-protected). Everything else is a customer page. */
const STAFF_PAGES = ["/admin", "/qr", "/kitchen", "/waiter", "/staff"];

function isStaffPage(): boolean {
  if (typeof window === "undefined") return false;
  const p = window.location.pathname.toLowerCase();
  return STAFF_PAGES.some((x) => p === x || p.startsWith(`${x}/`));
}

class HttpError extends Error {
  constructor(public status: number, msg: string) {
    super(msg);
  }
}

/**
 * Reads only what this visitor is allowed to see, straight from Supabase:
 *  - customers: dd_public_view → menu, public settings, their own table, their own orders/bookings
 *  - logged-in staff: dd_staff_view with a read key the server gives after PIN login
 * Nothing can be written from the browser directly; changes go through /api/op.
 */
class ViewTransport {
  private token: string | null = null;
  constructor(private url: string, private key: string) {
    try {
      this.token = localStorage.getItem(TOKEN_KEY);
    } catch {}
  }

  private async rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
    const headers: Record<string, string> = { apikey: this.key, "Content-Type": "application/json" };
    if (this.key.startsWith("eyJ")) headers.Authorization = `Bearer ${this.key}`;
    const res = await fetch(`${this.url}/rest/v1/rpc/${fn}`, { method: "POST", headers, body: JSON.stringify(args), cache: "no-store" });
    if (!res.ok) throw new HttpError(res.status, `Supabase ${fn} HTTP ${res.status}`);
    return (await res.json()) as T;
  }

  private setToken(t: string | null) {
    this.token = t;
    try {
      if (t) localStorage.setItem(TOKEN_KEY, t);
      else localStorage.removeItem(TOKEN_KEY);
    } catch {}
  }

  /** Ask our server for a read key, based on the PIN login cookie. */
  async fetchToken(): Promise<string | null> {
    const res = await fetch("/api/session-token", { method: "POST", cache: "no-store" }).catch(() => null);
    if (!res || !res.ok) {
      if (res && (res.status === 401 || res.status === 403)) this.setToken(null);
      return null;
    }
    const data = (await res.json()) as { token?: string };
    this.setToken(data.token ?? null);
    return this.token;
  }

  clearToken() {
    this.setToken(null);
  }

  async get(): Promise<AppState | null> {
    if (isStaffPage()) {
      const token = this.token ?? (await this.fetchToken());
      if (!token) return null;
      try {
        return (await this.rpc<{ state: AppState | null }>("dd_staff_view", { p_token: token })).state;
      } catch (e) {
        if (e instanceof HttpError && (e.status === 401 || e.status === 403 || e.status === 400)) {
          this.setToken(null);
          const t = await this.fetchToken();
          if (!t) return null;
          return (await this.rpc<{ state: AppState | null }>("dd_staff_view", { p_token: t })).state;
        }
        throw e;
      }
    }
    const params = new URLSearchParams(window.location.search);
    let mine: { orders?: unknown[]; bookings?: unknown[] } = {};
    try {
      mine = JSON.parse(localStorage.getItem(MINE_KEY) ?? "{}") ?? {};
    } catch {}
    return this.rpc<AppState | null>("dd_public_view", {
      p_table: params.get("table"),
      p_orders: Array.isArray(mine.orders) ? mine.orders.slice(-20) : [],
      p_bookings: Array.isArray(mine.bookings) ? mine.bookings.slice(-20) : [],
    });
  }

  async version(): Promise<number | null> {
    const v = await this.rpc<number | string | null>("dd_get_version", {});
    return v === null ? null : Number(v);
  }
}

/**
 * Multi-device adapter for real restaurant use. Every phone, the kitchen tablet and the admin PC
 * read the shared data in Supabase (each only the part they may see) and send changes to the
 * server, which checks the login and saves them. Updates arrive by polling (2s, 10s when hidden)
 * and instantly across tabs of the same browser via BroadcastChannel.
 */
export class RemoteApiAdapter implements DataAdapter {
  readonly name = "remote";
  private cache: AppState = createInitialState();
  private listeners = new Set<(s: AppState) => void>();
  private channel: BroadcastChannel | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private transport: ViewTransport;
  private lastVersion: number | null = null;
  private lastScope = "";

  constructor() {
    const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim().replace(/\/+$/, "");
    const key = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim();
    this.transport = new ViewTransport(url, key);
    if (typeof window !== "undefined" && "BroadcastChannel" in window) {
      this.channel = new BroadcastChannel(CHANNEL_NAME);
      this.channel.addEventListener("message", () => void this.refresh(true));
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

  async apply<T>(_recipe: Recipe<T>): Promise<T> {
    void _recipe;
    void cloneState;
    throw new Error("Direct writes are disabled; changes go through the server.");
  }

  subscribe(listener: (state: AppState) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  async refreshNow(): Promise<void> {
    await this.refresh(true);
    this.channel?.postMessage({ type: "state-changed" });
  }

  async reauth(): Promise<void> {
    this.transport.clearToken();
    await this.transport.fetchToken();
    await this.refresh(true);
  }

  /** What this page asks for (table in the URL, the visitor's saved orders). A change means reload. */
  private scope(): string {
    if (typeof window === "undefined") return "";
    let mine = "";
    try {
      mine = localStorage.getItem(MINE_KEY) ?? "";
    } catch {}
    return `${window.location.pathname}${window.location.search}|${mine}`;
  }

  private async refresh(force = false) {
    try {
      const scope = this.scope();
      if (scope !== this.lastScope) force = true;
      this.lastScope = scope;
      if (!force && this.lastVersion !== null) {
        const v = await this.transport.version().catch(() => null);
        if (v !== null && v === this.lastVersion) return; // nothing changed — skip the download
      }
      const s = await this.transport.get();
      if (s) {
        this.lastVersion = s.updatedAt;
        this.setCache(s);
      } else if (force) {
        this.lastVersion = null;
        this.setCache(createInitialState());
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
