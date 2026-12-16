import { NextResponse } from "next/server";
import { deviceCallers } from "@/lib/server/caller";
import { isDbConfigured, issueViewToken, loadState } from "@/lib/server/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST → a short-lived read key for the staff screens (dd_staff_view), only for a device that
 * is logged in with the Owner PIN, the shared staff PIN, or a staff member's own PIN.
 */
export async function POST() {
  if (!isDbConfigured()) return NextResponse.json({ error: "not_configured" }, { status: 503 });
  try {
    let callers = await deviceCallers(null);
    let top = callers.find((c) => c.role === "admin" || c.role === "staff");
    if (!top) {
      callers = await deviceCallers(await loadState());
      top = callers.find((c) => c.role === "member");
    }
    if (!top) return NextResponse.json({ error: "login_required" }, { status: 401, headers: { "Cache-Control": "no-store" } });
    const token =
      top.role === "member"
        ? await issueViewToken("member", top.member!.id, 1)
        : await issueViewToken(top.role as "admin" | "staff", null, top.role === "admin" ? 7 : 3);
    return NextResponse.json({ token }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("session-token", e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
