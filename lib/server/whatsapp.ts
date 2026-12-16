import "server-only";

export type WhatsAppProvider = "meta" | "twilio";

export interface SendResult {
  sent: boolean;
  provider?: WhatsAppProvider;
  id?: string;
  reason?: string;
}

function env(name: string): string {
  return (process.env[name] ?? "").trim();
}

export function getProvider(): WhatsAppProvider | null {
  const p = env("WHATSAPP_PROVIDER").toLowerCase();
  return p === "meta" || p === "twilio" ? p : null;
}

export function ownerNumber(): string {
  return env("WHATSAPP_OWNER_NUMBER").replace(/\D/g, "");
}

/** Meta WhatsApp Cloud API — free-form text (works inside the 24h customer-service window or for test numbers). */
async function sendViaMeta(to: string, body: string): Promise<SendResult> {
  const token = env("META_WA_TOKEN");
  const phoneId = env("META_WA_PHONE_NUMBER_ID");
  const version = env("META_WA_API_VERSION") || "v21.0";
  if (!token || !phoneId) return { sent: false, provider: "meta", reason: "META_WA_TOKEN / META_WA_PHONE_NUMBER_ID missing" };

  const res = await fetch(`https://graph.facebook.com/${version}/${phoneId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to,
      type: "text",
      text: { preview_url: false, body },
    }),
  });
  const data = (await res.json().catch(() => ({}))) as { messages?: { id: string }[]; error?: { message?: string } };
  if (!res.ok) return { sent: false, provider: "meta", reason: data.error?.message ?? `HTTP ${res.status}` };
  return { sent: true, provider: "meta", id: data.messages?.[0]?.id };
}

/** Twilio WhatsApp — Messages API with form-encoded body. */
async function sendViaTwilio(to: string, body: string): Promise<SendResult> {
  const sid = env("TWILIO_ACCOUNT_SID");
  const auth = env("TWILIO_AUTH_TOKEN");
  const from = env("TWILIO_WHATSAPP_FROM");
  if (!sid || !auth || !from) return { sent: false, provider: "twilio", reason: "TWILIO_ACCOUNT_SID / TWILIO_AUTH_TOKEN / TWILIO_WHATSAPP_FROM missing" };

  const form = new URLSearchParams({ From: from.startsWith("whatsapp:") ? from : `whatsapp:${from}`, To: `whatsapp:+${to}`, Body: body });
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${sid}:${auth}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: form.toString(),
  });
  const data = (await res.json().catch(() => ({}))) as { sid?: string; message?: string };
  if (!res.ok) return { sent: false, provider: "twilio", reason: data.message ?? `HTTP ${res.status}` };
  return { sent: true, provider: "twilio", id: data.sid };
}

/** Sends a text message to the restaurant owner's WhatsApp using the configured provider. */
export async function sendToOwner(body: string): Promise<SendResult> {
  const provider = getProvider();
  if (!provider) return { sent: false, reason: "not_configured" };
  const to = ownerNumber();
  if (!to) return { sent: false, provider, reason: "WHATSAPP_OWNER_NUMBER missing" };
  const text = body.slice(0, 4000);
  try {
    return provider === "meta" ? await sendViaMeta(to, text) : await sendViaTwilio(to, text);
  } catch (e) {
    return { sent: false, provider, reason: e instanceof Error ? e.message : "send_failed" };
  }
}

export function checkSecret(req: Request): boolean {
  // Cron jobs must send the secret; without NOTIFY_API_SECRET set, header access is disabled.
  const secret = env("NOTIFY_API_SECRET");
  if (!secret) return false;
  return req.headers.get("x-notify-secret") === secret;
}
