import { NextResponse } from "next/server";
import { isDbConfigured, loadState, saveState } from "@/lib/server/db";
import type { AppState } from "@/lib/types";
import { STATE_VERSION } from "@/lib/config";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function notConfigured() {
  return NextResponse.json(
    { error: "DATABASE_URL is not set. Configure PostgreSQL/Supabase or use NEXT_PUBLIC_DATA_ADAPTER=local." },
    { status: 503 },
  );
}

export async function GET() {
  if (!isDbConfigured()) return notConfigured();
  try {
    const state = await loadState();
    return NextResponse.json({ state }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "db_error" }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  if (!isDbConfigured()) return notConfigured();
  let body: { expectedUpdatedAt: number | null; state: AppState };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const s = body.state;
  if (!s || s.version !== STATE_VERSION || !Array.isArray(s.menu) || typeof s.updatedAt !== "number") {
    return NextResponse.json({ error: "invalid_state" }, { status: 400 });
  }
  try {
    const out = await saveState(s, body.expectedUpdatedAt ?? null);
    if (out.ok) return NextResponse.json({ ok: true });
    return NextResponse.json({ state: out.current }, { status: 409 });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "db_error" }, { status: 500 });
  }
}
