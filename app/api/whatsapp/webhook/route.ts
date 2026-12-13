import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Meta WhatsApp Cloud API webhook.
 *  GET  — verification handshake (set the same META_WA_VERIFY_TOKEN in the Meta App dashboard)
 *  POST — delivery/read receipts and incoming messages (logged; extend to auto-reply if desired)
 * Twilio: point the "When a message comes in" URL to this endpoint as well; it accepts form posts.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");
  const expected = process.env.META_WA_VERIFY_TOKEN ?? "";
  if (mode === "subscribe" && expected && token === expected && challenge) {
    return new Response(challenge, { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  return new Response("Forbidden", { status: 403 });
}

export async function POST(req: Request) {
  const type = req.headers.get("content-type") ?? "";
  try {
    if (type.includes("application/json")) {
      const payload = (await req.json()) as {
        entry?: { changes?: { value?: { statuses?: { status: string; id: string }[]; messages?: { from: string; text?: { body: string } }[] } }[] }[];
      };
      for (const entry of payload.entry ?? []) {
        for (const change of entry.changes ?? []) {
          for (const st of change.value?.statuses ?? []) console.info(`[whatsapp] message ${st.id} → ${st.status}`);
          for (const m of change.value?.messages ?? []) console.info(`[whatsapp] incoming from ${m.from}: ${m.text?.body ?? "(non-text)"}`);
        }
      }
    } else {
      const form = await req.formData();
      console.info(`[whatsapp:twilio] ${form.get("From")} → ${form.get("Body") ?? form.get("MessageStatus")}`);
    }
  } catch (e) {
    console.warn("[whatsapp] webhook parse error", e);
  }
  // Always 200 so the provider doesn't retry endlessly.
  return NextResponse.json({ received: true });
}
