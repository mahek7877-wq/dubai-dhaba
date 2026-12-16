import { NextResponse } from "next/server";
import { deviceCallers } from "@/lib/server/caller";
import { allowUpload, isDbConfigured } from "@/lib/server/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** POST { dishId } → a one-time storage path the Owner's browser may upload one dish photo to. */
export async function POST(req: Request) {
  if (!isDbConfigured()) return NextResponse.json({ error: "not_configured" }, { status: 503 });
  const callers = await deviceCallers(null);
  if (!callers.some((c) => c.role === "admin")) return NextResponse.json({ error: "Owner PIN needed to upload photos." }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { dishId?: string };
  const safeId = String(body.dishId || "dish").toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "dish";
  const rand = crypto.randomUUID().replace(/-/g, "").slice(0, 10);
  const path = `dishes/${safeId}-${Date.now().toString(36)}${rand}.jpg`;
  await allowUpload(path);
  return NextResponse.json({ path }, { headers: { "Cache-Control": "no-store" } });
}
