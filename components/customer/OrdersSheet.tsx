"use client";

import { ChefHat, Clock, PartyPopper, Plus, Receipt } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { useNow } from "@/lib/store";
import type { Order } from "@/lib/types";
import { cn, formatTime, lineLabel } from "@/lib/utils";
import { ProgressTracker, STATUS_STEPS, statusIndex } from "./MenuBits";

export function etaText(o: Order, now: number): string {
  if (o.status === "cancelled") return "Cancelled";
  if (o.status === "served") return o.channel === "delivery" ? "Delivered" : o.channel === "takeaway" ? "Picked up" : "Served";
  if (o.status === "ready") return "Ready — coming to your table";
  const remaining = Math.ceil((o.createdAt + o.etaMinutes * 60000 - now) / 60000);
  return remaining > 0 ? `~${remaining} min` : "Almost ready…";
}

export function OrderCard({ order, highlight = false }: { order: Order; highlight?: boolean }) {
  const now = useNow(15000);
  return (
    <div className={cn("rounded-2xl p-4 ring-1", highlight ? "bg-emerald-50/60 ring-emerald-700/30" : "bg-white ring-charcoal-100")}>
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <p className="font-mono text-sm font-bold text-emerald-900">{order.id}</p>
          <p className="text-xs text-charcoal-400">Placed {formatTime(order.createdAt)}</p>
        </div>
        <span
          className={cn(
            "chip",
            order.status === "served" ? "bg-charcoal-100 text-charcoal-600" : order.status === "ready" ? "bg-emerald-800 text-white" : "bg-gold-100 text-gold-700",
          )}
        >
          <Clock className="h-3 w-3" />
          {etaText(order, now)}
        </span>
      </div>
      <ProgressTracker status={order.status} />
      <ul className="mt-3 space-y-0.5 border-t border-dashed border-charcoal-200 pt-2 text-sm">
        {order.lines.map((l) => (
          <li key={l.lineId} className="flex justify-between gap-2 text-charcoal-700">
            <span>
              {l.qty} × {lineLabel(l)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function OrderConfirmation({ order, onClose, onTrack }: { order: Order | null; onClose: () => void; onTrack: () => void }) {
  if (!order) return null;
  return (
    <Modal open={!!order} onClose={onClose} title="Order Confirmed" size="sm">
      <div className="space-y-4 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-800 text-gold-300">
          <PartyPopper className="h-8 w-8" />
        </div>
        <div>
          <p className="text-xs uppercase tracking-widest text-charcoal-400">Order ID</p>
          <p className="font-mono text-3xl font-extrabold text-emerald-900">{order.id}</p>
          <p className="mt-1 text-sm text-charcoal-600">Table {order.tableId}</p>
        </div>
        <div className="rounded-2xl bg-gold-50 p-4 ring-1 ring-gold-200">
          <p className="flex items-center justify-center gap-2 text-sm font-semibold text-gold-700">
            <ChefHat className="h-4 w-4" /> Estimated preparation time
          </p>
          <p className="font-display text-4xl font-extrabold text-emerald-900">{order.etaMinutes} min</p>
        </div>
        <ProgressTracker status={order.status} />
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button className="btn-ghost" onClick={onClose}>
            <Plus className="h-4 w-4" /> Add more
          </button>
          <button className="btn-primary" onClick={onTrack}>
            Track live
          </button>
        </div>
      </div>
    </Modal>
  );
}

export function OrdersSheet({ open, onClose, orders, onBill }: { open: boolean; onClose: () => void; orders: Order[]; onBill: () => void }) {
  const active = orders.filter((o) => o.status !== "served");
  const latest = [...orders].sort((a, b) => statusIndex(a.status) - statusIndex(b.status))[0];
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Your Orders"
      footer={
        orders.length > 0 && (
          <div className="grid grid-cols-2 gap-2">
            <button className="btn-ghost" onClick={onClose}>
              <Plus className="h-4 w-4" /> Add more items
            </button>
            <button className="btn-gold" onClick={onBill}>
              <Receipt className="h-4 w-4" /> View Bill
            </button>
          </div>
        )
      }
    >
      {orders.length === 0 ? (
        <p className="py-10 text-center text-charcoal-400">No orders yet on this table.</p>
      ) : (
        <div className="space-y-3">
          {latest && active.length > 0 && (
            <p className="text-center text-sm text-charcoal-600">
              {active.length} order{active.length > 1 ? "s" : ""} in progress · Current stage:{" "}
              <b className="text-emerald-900">{STATUS_STEPS[statusIndex(latest.status)].label}</b>
            </p>
          )}
          {[...orders].reverse().map((o, i) => (
            <OrderCard key={o.id} order={o} highlight={i === 0 && o.status !== "served"} />
          ))}
        </div>
      )}
    </Modal>
  );
}
