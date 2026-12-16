import { NextResponse } from "next/server";
import { sendToOwner } from "@/lib/server/whatsapp";
import { deviceCallers } from "@/lib/server/caller";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/whatsapp/notify  { kind: "order" | "daily-report" | "test", message: string }
 * Sends the message to the owner's WhatsApp (WHATSAPP_OWNER_NUMBER) through Meta Cloud API or Twilio.
 * Messages are only ever delivered to the configured owner number, so this endpoint can't be abused as a relay.
 * Returns { sent: false, reason: "not_configured" } when no provider is set up (the app keeps working).
 */
export async function POST(req: Request) {
  // Only logged-in Owner / staff devices (new-order alerts are sent by the server itself).
  const callers = await deviceCallers(null);
  if (!callers.some((c) => c.role === "admin" || c.role === "staff")) return NextResponse.json({ sent: false, reason: "unauthorized" }, { status: 401 });
  let body: { kind?: string; message?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ sent: false, reason: "invalid_json" }, { status: 400 });
  }
  const kinds = ["order", "daily-report", "test"];
  if (!body.kind || !kinds.includes(body.kind) || typeof body.message !== "string" || !body.message.trim()) {
    return NextResponse.json({ sent: false, reason: "invalid_payload" }, { status: 400 });
  }
  const result = await sendToOwner(body.message);
  return NextResponse.json(result, { status: result.sent || result.reason === "not_configured" ? 200 : 502 });
}
