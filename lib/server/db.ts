import "server-only";
import type { AppState } from "../types";

/**
 * Server-side access to the shared data in Supabase.
 *
 *   NEXT_PUBLIC_SUPABASE_URL / SUPABASE_URL          https://<ref>.supabase.co
 *   NEXT_PUBLIC_SUPABASE_ANON_KEY / SUPABASE_KEY     publishable key
 *   DD_SERVER_SECRET                                 server-only key; must match public.dd_config
 *
 * Full read/write access (dd_srv_* functions) needs DD_SERVER_SECRET, which never reaches the browser.
 */

export type SaveOutcome = { ok: true } | { ok: false; current: AppState | null };

function cfg(): { url: string; key: string; secret: string } | null {
  const url = (process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim().replace(/\/+$/, "");
  const key = (process.env.SUPABASE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim();
  const secret = (process.env.DD_SERVER_SECRET ?? "").trim();
  return url && key && secret ? { url, key, secret } : null;
}

export function isDbConfigured(): boolean {
  return cfg() !== null;
}

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const c = cfg();
  if (!c) throw new Error("Database is not configured (DD_SERVER_SECRET / Supabase URL missing).");
  const headers: Record<string, string> = { apikey: c.key, "Content-Type": "application/json" };
  if (c.key.startsWith("eyJ")) headers.Authorization = `Bearer ${c.key}`;
  const res = await fetch(`${c.url}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers,
    body: JSON.stringify({ p_secret: c.secret, ...args }),
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Supabase ${fn} failed (${res.status}): ${text.slice(0, 200)}`);
  }
  const body = await res.text();
  return (body ? JSON.parse(body) : null) as T;
}

export async function loadState(): Promise<AppState | null> {
  return (await rpc<AppState | null>("dd_srv_get", {})) ?? null;
}

export async function saveState(next: AppState, expectedUpdatedAt: number | null): Promise<SaveOutcome> {
  const r = await rpc<{ ok: boolean; state?: AppState | null }>("dd_srv_save", { new_state: next, expected_updated_at: expectedUpdatedAt });
  return r.ok ? { ok: true } : { ok: false, current: r.state ?? null };
}

/** Read key for dd_staff_view (expires; deleted on logout). */
export async function issueViewToken(role: "admin" | "staff" | "member", memberId: string | null, days: number): Promise<string> {
  return rpc<string>("dd_srv_issue_token", { p_role: role, p_member: memberId, p_days: days });
}

export async function revokeViewToken(token: string): Promise<void> {
  await rpc<null>("dd_srv_revoke_token", { p_token: token });
}

export async function revokeMemberTokens(memberId: string): Promise<void> {
  await rpc<null>("dd_srv_revoke_member", { p_member: memberId });
}

/** Lets the browser upload exactly one photo to this storage path within 10 minutes. */
export async function allowUpload(path: string): Promise<void> {
  await rpc<null>("dd_srv_upload_ticket", { p_path: path });
}
