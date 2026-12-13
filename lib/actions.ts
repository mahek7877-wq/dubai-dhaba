"use client";

import { commit } from "./store";
import { createInitialState, getTable } from "./config";
import type {
  AppState,
  CartLine,
  Feedback,
  MenuItem,
  Order,
  OrderStatus,
  PaymentMode,
  Settings,
  TableSession,
  WaiterRequestType,
} from "./types";
import { uid } from "./utils";
import { notifyNewOrder } from "./notify";

export class ActionError extends Error {}

export function activeSession(state: AppState, tableId: string): TableSession | undefined {
  return state.sessions.find((s) => s.tableId === tableId && s.status === "active");
}

export function lastSession(state: AppState, tableId: string): TableSession | undefined {
  const list = state.sessions.filter((s) => s.tableId === tableId);
  return list.sort((a, b) => b.openedAt - a.openedAt)[0];
}

export function sessionOrders(state: AppState, sessionId: string): Order[] {
  return state.orders.filter((o) => o.sessionId === sessionId).sort((a, b) => a.createdAt - b.createdAt);
}

function computeEta(state: AppState, lines: CartLine[]): number {
  const maxPrep = Math.max(
    5,
    ...lines.map((l) => state.menu.find((m) => m.id === l.itemId)?.prepTime ?? 10),
  );
  const queue = state.orders.filter((o) => o.status === "received" || o.status === "preparing").length;
  return Math.round(maxPrep + Math.min(15, queue * 2));
}

// ---------------------------------------------------------------- Customer actions

export async function placeOrder(tableId: string, lines: CartLine[]): Promise<Order> {
  const table = getTable(tableId);
  if (!table) throw new ActionError("Invalid table. Please scan the QR code on your table again.");
  if (lines.length === 0) throw new ActionError("Your cart is empty.");

  const order = await commit((s) => {
    const unavailable = lines.filter((l) => !s.menu.find((m) => m.id === l.itemId && m.inStock));
    if (unavailable.length) {
      throw new ActionError(`Sorry, now out of stock: ${unavailable.map((l) => l.name).join(", ")}. Please remove and try again.`);
    }
    let session = activeSession(s, table.id);
    if (!session) {
      session = { id: uid("ses"), tableId: table.id, openedAt: Date.now(), status: "active", paymentStatus: "unpaid" };
      s.sessions.push(session);
    } else if (session.paymentStatus === "paid") {
      throw new ActionError("This table's bill is already settled. Please ask staff to open a new session.");
    }
    // Re-price from live menu so stale carts can't use old prices.
    const priced = lines.map((l) => {
      const item = s.menu.find((m) => m.id === l.itemId)!;
      const variant = l.variantId ? item.variants?.find((v) => v.id === l.variantId) : undefined;
      return { ...l, name: item.name, isVeg: item.isVeg, unitPrice: variant ? variant.price : item.price, variantName: variant?.name ?? l.variantName };
    });
    s.orderCounter += 1;
    const o: Order = {
      id: `DD-${s.orderCounter}`,
      tableId: table.id,
      sessionId: session.id,
      lines: priced,
      status: "received",
      etaMinutes: computeEta(s, priced),
      createdAt: Date.now(),
    };
    s.orders.push(o);
    // If the bill had been requested and guests add more, reopen it.
    if (session.paymentStatus === "requested") session.paymentStatus = "unpaid";
    return o;
  });

  void notifyNewOrder(order);
  return order;
}

export async function callWaiter(tableId: string, type: WaiterRequestType): Promise<void> {
  if (!getTable(tableId)) throw new ActionError("Invalid table.");
  await commit((s) => {
    const dup = s.waiterRequests.find((r) => r.tableId === tableId && r.type === type && !r.resolved);
    if (dup) {
      dup.createdAt = Date.now();
      return;
    }
    s.waiterRequests.push({ id: uid("wr"), tableId, type, createdAt: Date.now(), resolved: false });
  });
}

export async function requestBill(tableId: string, mode: PaymentMode): Promise<void> {
  await commit((s) => {
    const session = activeSession(s, tableId);
    if (!session) throw new ActionError("No active orders on this table.");
    if (session.paymentStatus === "paid") return;
    session.paymentMode = mode;
    session.paymentStatus = "requested";
    session.billRequestedAt = Date.now();
    if (mode === "cash") {
      s.waiterRequests.push({ id: uid("wr"), tableId, type: "Bring Bill (Cash)", createdAt: Date.now(), resolved: false });
    }
  });
}

export async function claimUpiPayment(tableId: string, upiRef: string): Promise<void> {
  await commit((s) => {
    const session = activeSession(s, tableId);
    if (!session) throw new ActionError("No active session.");
    session.paymentMode = "online";
    if (session.paymentStatus !== "paid") session.paymentStatus = "requested";
    session.paymentClaimedAt = Date.now();
    session.paymentRef = upiRef.trim() || undefined;
    session.billRequestedAt = session.billRequestedAt ?? Date.now();
  });
}

/** Called after a successful Razorpay checkout (razorpay_payment_id is verifiable in the Razorpay dashboard). */
export async function confirmOnlinePayment(tableId: string, amount: number, ref: string): Promise<void> {
  await commit((s) => {
    const session = activeSession(s, tableId);
    if (!session) throw new ActionError("No active session.");
    session.paymentMode = "online";
    session.paymentStatus = "paid";
    session.paymentRef = ref;
    session.amountPaid = amount;
    session.paidAt = Date.now();
  });
}

export async function submitFeedback(fb: Omit<Feedback, "id" | "createdAt">): Promise<void> {
  await commit((s) => {
    s.feedback.push({ ...fb, id: uid("fb"), createdAt: Date.now() });
  });
}

// ---------------------------------------------------------------- Kitchen actions

const NEXT_STATUS: Record<OrderStatus, OrderStatus | null> = {
  received: "preparing",
  preparing: "ready",
  ready: "served",
  served: null,
};

export async function advanceOrder(orderId: string): Promise<void> {
  await commit((s) => {
    const o = s.orders.find((x) => x.id === orderId);
    if (!o) return;
    const next = NEXT_STATUS[o.status];
    if (!next) return;
    o.status = next;
    const now = Date.now();
    if (next === "preparing") o.startedAt = now;
    if (next === "ready") o.readyAt = now;
    if (next === "served") o.servedAt = now;
  });
}

export async function setOrderStatus(orderId: string, status: OrderStatus): Promise<void> {
  await commit((s) => {
    const o = s.orders.find((x) => x.id === orderId);
    if (!o) return;
    o.status = status;
    const now = Date.now();
    if (status === "preparing" && !o.startedAt) o.startedAt = now;
    if (status === "ready" && !o.readyAt) o.readyAt = now;
    if (status === "served" && !o.servedAt) o.servedAt = now;
  });
}

// ---------------------------------------------------------------- Admin actions

export async function resolveWaiterRequest(id: string): Promise<void> {
  await commit((s) => {
    const r = s.waiterRequests.find((x) => x.id === id);
    if (r) {
      r.resolved = true;
      r.resolvedAt = Date.now();
    }
  });
}

export async function markSessionPaid(sessionId: string, mode: PaymentMode, amount: number): Promise<void> {
  await commit((s) => {
    const ses = s.sessions.find((x) => x.id === sessionId);
    if (!ses) return;
    ses.paymentMode = mode;
    ses.paymentStatus = "paid";
    ses.amountPaid = amount;
    ses.paidAt = Date.now();
    s.waiterRequests
      .filter((r) => r.tableId === ses.tableId && r.type === "Bring Bill (Cash)" && !r.resolved)
      .forEach((r) => {
        r.resolved = true;
        r.resolvedAt = Date.now();
      });
  });
}

export async function closeSession(sessionId: string): Promise<void> {
  await commit((s) => {
    const ses = s.sessions.find((x) => x.id === sessionId);
    if (!ses) return;
    const pending = s.orders.filter((o) => o.sessionId === sessionId && o.status !== "served");
    pending.forEach((o) => {
      o.status = "served";
      o.servedAt = o.servedAt ?? Date.now();
    });
    ses.status = "closed";
    ses.closedAt = Date.now();
  });
}

export async function toggleStock(itemId: string): Promise<void> {
  await commit((s) => {
    const m = s.menu.find((x) => x.id === itemId);
    if (m) m.inStock = !m.inStock;
  });
}

export async function upsertMenuItem(item: MenuItem): Promise<void> {
  await commit((s) => {
    const idx = s.menu.findIndex((m) => m.id === item.id);
    if (idx >= 0) s.menu[idx] = item;
    else s.menu.push(item);
  });
}

export async function deleteMenuItem(itemId: string): Promise<void> {
  await commit((s) => {
    s.menu = s.menu.filter((m) => m.id !== itemId);
  });
}

export async function updateSettings(patch: Partial<Settings>): Promise<void> {
  await commit((s) => {
    s.settings = { ...s.settings, ...patch };
  });
}

export async function markReportSent(day: string): Promise<void> {
  await commit((s) => {
    if (!s.reportsSent.includes(day)) s.reportsSent.push(day);
    s.reportsSent = s.reportsSent.slice(-60);
  });
}

export async function resetDemoData(keepMenuAndSettings: boolean): Promise<void> {
  await commit((s) => {
    const fresh = createInitialState();
    if (keepMenuAndSettings) {
      fresh.menu = s.menu;
      fresh.settings = s.settings;
      fresh.orderCounter = s.orderCounter;
    }
    Object.assign(s, fresh);
  });
}
