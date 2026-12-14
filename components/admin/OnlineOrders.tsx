"use client";

import { useState } from "react";
import { Banknote, Bike, CheckCheck, ChefHat, Clock, MapPin, MessageCircle, Package, Phone, Smartphone, Store, XCircle } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { ProgressTracker, stepLabels, statusIndex } from "@/components/customer/MenuBits";
import { advanceOrder, cancelOrder, markSessionPaid } from "@/lib/actions";
import { useNow } from "@/lib/store";
import type { AppState, Order, PaymentMode } from "@/lib/types";
import { cn, computeBill, dateKey, formatElapsed, formatINR, formatTime, isOnlineOrder, lineLabel, linesSubtotal, phoneLink, waLink } from "@/lib/utils";

export interface OnlineCan {
  update: boolean;
  pay: boolean;
  cancel: boolean;
}

export function onlineOrderTotal(o: Order, gstRate: number): number {
  return computeBill(linesSubtotal(o.lines), gstRate).total + (o.deliveryFee ?? 0);
}

const PAY_LABEL: Record<PaymentMode, string> = { online: "UPI / Online", cash: "Cash on delivery", counter: "Pay at pickup" };

export function OnlineOrders({ state, can, by }: { state: AppState; can: OnlineCan; by: string }) {
  const [tab, setTab] = useState<"active" | "done">("active");
  const today = dateKey();
  const online = state.orders.filter(isOnlineOrder).sort((a, b) => b.createdAt - a.createdAt);
  const isActive = (o: Order) => {
    const ses = state.sessions.find((s) => s.id === o.sessionId);
    return o.status !== "cancelled" && (o.status !== "served" || ses?.paymentStatus !== "paid");
  };
  const active = online.filter(isActive);
  const done = online.filter((o) => !isActive(o) && dateKey(o.createdAt) === today);

  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap items-center gap-3 p-3">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold text-emerald-900">
          <Bike className="h-5 w-5 text-gold-500" /> Online orders
        </h2>
        <div className="ml-auto flex overflow-hidden rounded-xl ring-1 ring-charcoal-200">
          <button onClick={() => setTab("active")} className={cn("px-3 py-2 text-xs font-bold", tab === "active" ? "bg-emerald-800 text-white" : "bg-white")}>
            Active ({active.length})
          </button>
          <button onClick={() => setTab("done")} className={cn("px-3 py-2 text-xs font-bold", tab === "done" ? "bg-emerald-800 text-white" : "bg-white")}>
            Completed today ({done.length})
          </button>
        </div>
      </div>
      {(tab === "active" ? active : done).length === 0 ? (
        <p className="card py-12 text-center text-sm text-charcoal-400">{tab === "active" ? "No online orders right now." : "No completed online orders today."}</p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {(tab === "active" ? active : done).map((o) => (
            <OnlineCard key={o.id} order={o} state={state} can={can} by={by} />
          ))}
        </div>
      )}
    </div>
  );
}

function OnlineCard({ order: o, state, can, by }: { order: Order; state: AppState; can: OnlineCan; by: string }) {
  const toast = useToast();
  const now = useNow(1000);
  const [busy, setBusy] = useState(false);
  const ses = state.sessions.find((s) => s.id === o.sessionId);
  const sub = linesSubtotal(o.lines);
  const bill = computeBill(sub, state.settings.gstRate);
  const total = bill.total + (o.deliveryFee ?? 0);
  const paid = ses?.paymentStatus === "paid";
  const labels = stepLabels(o.channel);
  const nextLabel = o.status === "received" ? "Start preparing" : o.status === "preparing" ? labels[2] : o.status === "ready" ? labels[3] : null;
  const c = o.customer;

  const run = async (fn: () => Promise<void>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      toast("success", ok);
    } catch (e) {
      toast("error", "Couldn't update", e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const msg =
    o.status === "cancelled"
      ? `Hello ${c?.name}, sorry — your Dubai Dhaba order ${o.id} has been cancelled. Please call us for help.`
      : `Hello ${c?.name}, your Dubai Dhaba order ${o.id} (${formatINR(total)}) is ${o.status === "received" ? "confirmed" : labels[statusIndex(o.status)].toLowerCase()}. Thank you!`;

  return (
    <article className={cn("card overflow-hidden", o.status === "cancelled" && "opacity-60")}>
      <div className={cn("flex items-center gap-3 px-4 py-2.5 text-white", o.channel === "delivery" ? "bg-emerald-900" : "bg-charcoal-800")}>
        {o.channel === "delivery" ? <Bike className="h-5 w-5 text-gold-300" /> : <Package className="h-5 w-5 text-gold-300" />}
        <span className="font-display text-lg font-bold">{o.channel === "delivery" ? "Delivery" : "Takeaway"}</span>
        <span className="font-mono text-sm text-white/70">{o.id}</span>
        <span className="ml-auto flex items-center gap-1 font-mono text-sm">
          <Clock className="h-4 w-4" /> {o.status === "served" || o.status === "cancelled" ? formatTime(o.createdAt) : formatElapsed(now - o.createdAt)}
        </span>
      </div>
      <div className="space-y-3 p-4">
        {c && (
          <div className="rounded-xl bg-charcoal-50 p-3 text-sm">
            <p className="font-bold">{c.name}</p>
            <div className="mt-1 flex flex-wrap gap-2">
              <a href={phoneLink(c.phone)} className="btn bg-white px-2.5 py-1.5 text-xs ring-1 ring-charcoal-200">
                <Phone className="h-3.5 w-3.5" /> {c.phone}
              </a>
              <a href={waLink(`91${c.phone}`, msg)} target="_blank" rel="noopener noreferrer" className="btn bg-[#25D366] px-2.5 py-1.5 text-xs text-white">
                <MessageCircle className="h-3.5 w-3.5" /> WhatsApp update
              </a>
            </div>
            {c.address && (
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${c.address}, Pune`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 flex items-start gap-1.5 text-xs text-emerald-800 hover:underline"
              >
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {c.address}
                {c.landmark ? ` (near ${c.landmark})` : ""}
              </a>
            )}
            {c.note && <p className="mt-1 text-xs font-semibold text-gold-700">📝 {c.note}</p>}
          </div>
        )}
        <ul className="text-sm">
          {o.lines.map((l) => (
            <li key={l.lineId} className="flex justify-between gap-2">
              <span>
                {l.qty} × {lineLabel(l)}
                {l.note ? <span className="text-xs text-gold-700"> — {l.note}</span> : null}
              </span>
              <span className="text-charcoal-600">{formatINR(l.qty * l.unitPrice)}</span>
            </li>
          ))}
          <li className="mt-1 flex justify-between border-t border-dashed border-charcoal-200 pt-1 text-xs text-charcoal-600">
            <span>GST {state.settings.gstRate}%{o.deliveryFee ? ` + delivery ${formatINR(o.deliveryFee)}` : ""}</span>
            <span>{formatINR(bill.gst + (o.deliveryFee ?? 0))}</span>
          </li>
          <li className="flex justify-between font-extrabold text-emerald-900">
            <span>Total</span>
            <span>{formatINR(total)}</span>
          </li>
        </ul>
        <ProgressTracker status={o.status} channel={o.channel} />
        {o.cancelReason && <p className="text-xs font-semibold text-red-700">{o.cancelReason}</p>}

        <div className={cn("flex flex-wrap items-center gap-2 rounded-xl p-2.5 text-sm", paid ? "bg-emerald-50" : ses?.paymentClaimedAt ? "bg-fuchsia-50" : "bg-gold-50")}>
          {ses?.paymentMode === "online" ? <Smartphone className="h-4 w-4" /> : ses?.paymentMode === "cash" ? <Banknote className="h-4 w-4" /> : <Store className="h-4 w-4" />}
          <span className="font-semibold">{ses?.paymentMode ? PAY_LABEL[ses.paymentMode] : "—"}</span>
          <span className={cn("font-bold", paid ? "text-emerald-800" : ses?.paymentClaimedAt ? "text-fuchsia-700" : "text-gold-700")}>
            {paid ? "· Paid ✓" : ses?.paymentClaimedAt ? `· Customer says paid${ses.paymentRef ? ` (UTR ${ses.paymentRef})` : ""} — verify` : "· Not paid yet"}
          </span>
          {!paid && can.pay && o.status !== "cancelled" && ses && (
            <button className="btn-primary ml-auto px-3 py-1.5 text-xs" disabled={busy} onClick={() => run(() => markSessionPaid(ses.id, ses.paymentMode ?? "cash", total), `${o.id} marked paid`)}>
              Mark paid
            </button>
          )}
        </div>

        {o.status !== "cancelled" && (
          <div className="flex flex-wrap gap-2">
            {nextLabel && can.update && (
              <button className="btn-gold flex-1" disabled={busy} onClick={() => run(() => advanceOrder(o.id), `${o.id}: ${nextLabel}`)}>
                {o.status === "received" ? <ChefHat className="h-4 w-4" /> : <CheckCheck className="h-4 w-4" />} {nextLabel}
              </button>
            )}
            {can.cancel && o.status !== "served" && (
              <button
                className="btn-ghost text-red-700"
                disabled={busy}
                onClick={() => {
                  const reason = window.prompt("Reason for cancelling (shown to the customer)?", "Item not available");
                  if (reason !== null) void run(() => cancelOrder(o.id, reason, by), `${o.id} cancelled`);
                }}
              >
                <XCircle className="h-4 w-4" /> Cancel
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
