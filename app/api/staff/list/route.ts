import { NextResponse } from "next/server";
import { normalizeState } from "@/lib/config";
import { isDbConfigured, loadState } from "@/lib/server/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Names on the Staff login screen (first name + role only; nothing else about staff is public). */
export async function GET() {
  if (!isDbConfigured()) return NextResponse.json({ staff: [] });
  const raw = await loadState().catch(() => null);
  const staff = raw ? normalizeState(raw).staff.filter((s) => s.active).map((s) => ({ id: s.id, name: s.name, role: s.role })) : [];
  return NextResponse.json({ staff }, { headers: { "Cache-Control": "no-store" } });
}
