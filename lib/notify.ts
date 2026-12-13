"use client";

import { getAdapter } from "./store";
import type { Order } from "./types";
import { formatOrderMessage } from "./whatsapp-format";

export interface NotifyResult {
  sent: boolean;
  provider?: string;
  reason?: string;
}

const secret = process.env.NEXT_PUBLIC_NOTIFY_API_SECRET ?? "";

export async function postWhatsApp(kind: "order" | "daily-report" | "test", message: string, to?: string): Promise<NotifyResult> {
  try {
    const res = await fetch("/api/whatsapp/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(secret ? { "x-notify-secret": secret } : {}) },
      body: JSON.stringify({ kind, message, to }),
    });
    const data = (await res.json()) as NotifyResult;
    return data;
  } catch (e) {
    return { sent: false, reason: e instanceof Error ? e.message : "network_error" };
  }
}

export async function notifyNewOrder(order: Order): Promise<NotifyResult | null> {
  const settings = getAdapter().snapshot().settings;
  if (!settings.autoSendOrderAlerts) return null;
  return postWhatsApp("order", formatOrderMessage(order, settings), settings.ownerWhatsapp);
}
