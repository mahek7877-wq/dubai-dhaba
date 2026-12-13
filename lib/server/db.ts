import "server-only";
import { Pool } from "pg";
import type { AppState } from "../types";

/**
 * PostgreSQL / Supabase persistence for the remote adapter.
 * Uses DATABASE_URL (a Supabase "connection string" works as-is).
 * State is stored as a versioned JSONB document with optimistic concurrency
 * (updated_at must match on write), which is ideal for a single-restaurant deployment.
 * See db/schema.sql for the table plus optional normalized reporting views.
 */

const globalForPg = globalThis as unknown as { ddPool?: Pool; ddSchemaReady?: Promise<void> };

export function isDbConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

function pool(): Pool {
  if (!globalForPg.ddPool) {
    const url = process.env.DATABASE_URL!;
    const needsSsl = /supabase\.co|sslmode=require/.test(url) || process.env.DATABASE_SSL === "true";
    globalForPg.ddPool = new Pool({
      connectionString: url,
      max: 5,
      ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
    });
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

export async function loadState(): Promise<AppState | null> {
  await ensureSchema();
  const r = await pool().query<{ data: AppState }>("SELECT data FROM app_state WHERE id = 1");
  return r.rows[0]?.data ?? null;
}

export type SaveOutcome = { ok: true } | { ok: false; current: AppState | null };

export async function saveState(next: AppState, expectedUpdatedAt: number | null): Promise<SaveOutcome> {
  await ensureSchema();
  if (expectedUpdatedAt === null) {
    const ins = await pool().query(
      "INSERT INTO app_state (id, data, updated_at) VALUES (1, $1::jsonb, $2) ON CONFLICT (id) DO NOTHING",
      [JSON.stringify(next), next.updatedAt],
    );
    if (ins.rowCount === 1) return { ok: true };
    return { ok: false, current: await loadState() };
  }
  const upd = await pool().query(
    "UPDATE app_state SET data = $1::jsonb, updated_at = $2 WHERE id = 1 AND updated_at = $3",
    [JSON.stringify(next), next.updatedAt, expectedUpdatedAt],
  );
  if (upd.rowCount === 1) return { ok: true };
  return { ok: false, current: await loadState() };
}
