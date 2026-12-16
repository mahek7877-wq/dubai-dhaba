import { NextResponse } from "next/server";
import { computeDailyReport } from "@/lib/analytics";
import { formatDailyReport } from "@/lib/whatsapp-format";
import { isDbConfigured, loadState } from "@/lib/server/db";
import { checkSecret, sendToOwner } from "@/lib/server/whatsapp";
import { deviceCallers } from "@/lib/server/caller";
import { dateKey } from "@/lib/utils";

async function allowed(req: Request): Promise<boolean> {
  if (checkSecret(req)) return true;
  return (await deviceCallers(null)).some((c) => c.role === "admin");
}

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Server-side Daily Sales Summary for cron jobs (requires the PostgreSQL/Supabase adapter).
 *   GET /api/whatsapp/daily-report?day=YYYY-MM-DD&preview=1   → returns the report text
 *   POST /api/whatsapp/daily-report?day=YYYY-MM-DD            → sends it to the owner's WhatsApp
 * Example VPS crontab at 23:30 IST (server in IST):
 *   30 23 * * * curl -s -X POST -H "x-notify-secret: $NOTIFY_API_SECRET" https://your-domain/api/whatsapp/daily-report
 * In local (browser-storage) mode, the Admin Dashboard sends the report automatically at closing time instead.
 */
async function build(req: Request) {
  const url = new URL(req.url);
  const day = url.searchParams.get("day") || dateKey(new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" })));
  const state = await loadState();
  if (!state) return null;
  return { day, text: formatDailyReport(computeDailyReport(state, day), state.settings) };
}

export async function GET(req: Request) {
  if (!(await allowed(req))) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!isDbConfigured()) return NextResponse.json({ error: "DATABASE_URL not configured" }, { status: 503 });
  const r = await build(req);
  if (!r) return NextResponse.json({ error: "no_data" }, { status: 404 });
  return NextResponse.json(r);
}

export async function POST(req: Request) {
  if (!(await allowed(req))) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!isDbConfigured()) return NextResponse.json({ error: "DATABASE_URL not configured" }, { status: 503 });
  const r = await build(req);
  if (!r) return NextResponse.json({ error: "no_data" }, { status: 404 });
  const result = await sendToOwner(r.text);
  return NextResponse.json({ ...result, day: r.day }, { status: result.sent ? 200 : 502 });
}
