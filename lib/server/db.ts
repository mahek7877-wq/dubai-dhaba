import "server-only";
import { Pool } from "pg";
import type { AppState } from "../types";

/**
 * Server-side persistence for the remote adapter. Two interchangeable back-ends:
 *
 *  1. Supabase REST (recommended on Vercel — no DB password, no connection pooling issues)
 *       SUPABASE_URL=https://<ref>.supabase.co
 *       SUPABASE_KEY=<publishable / anon key>
 *     Requires the `app_state` table and the dd_get_state / dd_save_state functions from db/schema.sql.
 *
 *  2. Direct PostgreSQL (own VPS or any Postgres)
 *       DATABASE_URL=postgres://user:pass@host:5432/db
 *
 * Both store the state as one JSONB document with optimistic concurrency
 * (a write only succeeds if it is based on the latest version).
 */

export type SaveOutcome = { ok: true } | { ok: false; current: AppState | null };

function supabaseConfig(): { url: string; key: string } | null {
  const url = (process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim().replace(/\/+$/, "");
  const key = (process.env.SUPABASE_KEY ?? process.env.SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim();
  return url && key ? { url, key } : null;
}

export function isDbConfigured(): boolean {
  return Boolean(supabaseConfig() || process.env.DATABASE_URL);
}

// ------------------------------------------------------------------ Supabase REST (RPC)

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const cfg = supabaseConfig()!;
  const headers: Record<string, string> = { apikey: cfg.key, "Content-Type": "application/json" };
  // Legacy anon keys are JWTs and also go in the Authorization header; new sb_publishable_ keys must not.
  if (cfg.key.startsWith("eyJ")) headers.Authorization = `Bearer ${cfg.key}`;
  const res = await fetch(`${cfg.url}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers,
    body: JSON.stringify(args),
    cache: "no-store",
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Supabase ${fn} failed (${res.status}): ${text.slice(0, 200)}`);
  }
  return (await res.json()) as T;
}

// ------------------------------------------------------------------ Direct Postgres

const globalForPg = globalThis as unknown as { ddPool?: Pool; ddSchemaReady?: Promise<void> };

function pool(): Pool {
  if (!globalForPg.ddPool) {
    const url = process.env.DATABASE_URL!;
    const needsSsl = /supabase\.(co|com)|sslmode=require/.test(url) || process.env.DATABASE_SSL === "true";
    globalForPg.ddPool = new Pool({ connectionString: url, max: 5, ssl: needsSsl ? { rejectUnauthorized: false } : undefined });
  }
  return globalForPg.ddPool;
}

async function ensureSchema(): Promise<void> {
  if (!globalForPg.ddSchemaReady) {
    globalForPg.ddSchemaReady = pool()
      .query(
        `CREATE TABLE IF NOT EXISTS app_state (
           id          SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
           data        JSONB    NOT NULL,
           updated_at  BIGINT   NOT NULL
         )`,
      )
      .then(() => undefined)
      .catch((e) => {
        globalForPg.ddSchemaReady = undefined;
        throw e;
      });
  }
  return globalForPg.ddSchemaReady;
}

// ------------------------------------------------------------------ Public API

export async function loadState(): Promise<AppState | null> {
  if (supabaseConfig()) {
    return (await rpc<AppState | null>("dd_get_state", {})) ?? null;
  }
  await ensureSchema();
  const r = await pool().query<{ data: AppState }>("SELECT data FROM app_state WHERE id = 1");
  return r.rows[0]?.data ?? null;
}

export async function saveState(next: AppState, expectedUpdatedAt: number | null): Promise<SaveOutcome> {
  if (supabaseConfig()) {
    const r = await rpc<{ ok: boolean; state?: AppState | null }>("dd_save_state", {
      new_state: next,
      expected_updated_at: expectedUpdatedAt,
    });
    return r.ok ? { ok: true } : { ok: false, current: r.state ?? null };
  }
  await ensureSchema();
  if (expectedUpdatedAt === null) {
    const ins = await pool().query(
      "INSERT INTO app_state (id, data, updated_at) VALUES (1, $1::jsonb, $2) ON CONFLICT (id) DO NOTHING",
      [JSON.stringify(next), next.updatedAt],
    );
    if (ins.rowCount === 1) return { ok: true };
    return { ok: false, current: await loadState() };
  }
  const upd = await pool().query("UPDATE app_state SET data = $1::jsonb, updated_at = $2 WHERE id = 1 AND updated_at = $3", [
    JSON.stringify(next),
    next.updatedAt,
    expectedUpdatedAt,
  ]);
  if (upd.rowCount === 1) return { ok: true };
  return { ok: false, current: await loadState() };
}
