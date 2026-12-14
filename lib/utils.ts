import type { CartLine, Order, Settings } from "./types";

export function cn(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(" ");
}

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2, minimumFractionDigits: 0 });
export function formatINR(n: number): string {
  return inr.format(Math.round(n * 100) / 100);
}

export function uid(prefix = ""): string {
  const rnd =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().replace(/-/g, "").slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  return prefix ? `${prefix}_${rnd}` : rnd;
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function linesSubtotal(lines: CartLine[]): number {
  return round2(lines.reduce((s, l) => s + l.unitPrice * l.qty, 0));
}

export interface BillBreakdown {
  subtotal: number;
  cgst: number;
  sgst: number;
  gst: number;
  roundOff: number;
  total: number;
}

export function computeBill(subtotal: number, gstRate: number): BillBreakdown {
  const gst = round2((subtotal * gstRate) / 100);
  const half = round2(gst / 2);
  const raw = subtotal + half * 2;
  const total = Math.round(raw);
  return { subtotal: round2(subtotal), cgst: half, sgst: half, gst: half * 2, roundOff: round2(total - raw), total };
}

export function orderTotal(order: Order, settings: Settings): number {
  return computeBill(linesSubtotal(order.lines), settings.gstRate).total;
}

/** Aggregate identical lines across orders for an itemized bill. */
export function aggregateLines(orders: Order[]): CartLine[] {
  const map = new Map<string, CartLine>();
  for (const o of orders) {
    for (const l of o.lines) {
      const key = `${l.itemId}|${l.variantId ?? ""}|${l.unitPrice}`;
      const ex = map.get(key);
      if (ex) ex.qty += l.qty;
      else map.set(key, { ...l, note: undefined, spice: undefined });
    }
  }
  return [...map.values()];
}

export function minutesSince(ts: number, now: number): number {
  return Math.max(0, (now - ts) / 60000);
}

export function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => n.toString().padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true });
}

export function dateKey(ts: number | Date = Date.now()): string {
  const d = new Date(ts);
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function isSameDay(ts: number, day: string): boolean {
  return dateKey(ts) === day;
}

export function lineLabel(l: CartLine): string {
  return l.variantName ? `${l.name} (${l.variantName})` : l.name;
}

export function buildUpiUri(opts: { upiId: string; payee: string; amount: number; note: string; ref?: string }): string {
  const params = new URLSearchParams({
    pa: opts.upiId,
    pn: opts.payee,
    am: opts.amount.toFixed(2),
    cu: "INR",
    tn: opts.note,
  });
  if (opts.ref) params.set("tr", opts.ref);
  return `upi://pay?${params.toString()}`;
}

function escapeWifi(v: string): string {
  return v.replace(/([\\;,:"])/g, "\\$1");
}

export function buildWifiUri(ssid: string, password: string, security: "WPA" | "WEP" | "nopass"): string {
  if (security === "nopass") return `WIFI:T:nopass;S:${escapeWifi(ssid)};;`;
  return `WIFI:T:${security};S:${escapeWifi(ssid)};P:${escapeWifi(password)};;`;
}

export function waLink(phoneDigits: string, text: string): string {
  const phone = phoneDigits.replace(/\D/g, "");
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

/** "T4", "Takeaway" or "Delivery" — where an order goes. */
export function orderPlace(o: { tableId: string; channel?: string }): string {
  if (o.channel === "takeaway") return "Takeaway";
  if (o.channel === "delivery") return "Delivery";
  return o.tableId;
}

export function isOnlineOrder(o: { channel?: string }): boolean {
  return o.channel === "takeaway" || o.channel === "delivery";
}

export function isOpenOrder(o: { status: string }): boolean {
  return o.status !== "served" && o.status !== "cancelled";
}

export function phoneLink(phone: string): string {
  return `tel:+91${phone.replace(/\D/g, "").slice(-10)}`;
}
