/**
 * Every change to the restaurant data, with who is allowed to make it.
 *
 * With Supabase configured these run ONLY on the server (/api/op): the browser sends the
 * operation name + arguments, the server checks the caller's login, runs the recipe on the
 * latest data and saves it. Customers can therefore only place orders / bookings and act on
 * their own table or their own order — they can never read or overwrite the rest.
 * In local demo mode (no database) the same recipes run in the browser.
 */
import { createInitialState, getTable, ONLINE_TABLE_ID } from "./config";
import { deductForOrder, logMove, restoreForOrder, shortages, syncMenuWithStock } from "./inventory";
import type {
  AppState,
  Booking,
  CartLine,
  Ingredient,
  MenuItem,
  Order,
  OrderChannel,
  OrderStatus,
  PaymentMode,
  Permission,
  Recipe,
  Settings,
  StaffMember,
  StaffRole,
  StaffTask,
  TableSession,
  TaskStatus,
  WaiterRequestType,
} from "./types";
import { uid } from "./utils";

export class ActionError extends Error {}

// ---------------------------------------------------------------- Who is calling

export type CallerRole = "public" | "staff" | "admin" | "member";

export interface Caller {
  role: CallerRole;
  /** Logged-in staff member (Staff app), without the PIN hash. */
  member?: Omit<StaffMember, "pinHash">;
}

/**
 * "public"  – anyone (customers)
 * "admin"   – Owner PIN only
 * Permission – Owner, plus staff members whose role has this permission
 * "kitchen:<Permission>" – also allowed for the shared kitchen/waiter PIN
 * "member"  – Owner or any logged-in staff member
 */
type Need = "public" | "admin" | "member" | Permission | `kitchen:${Permission}`;

export function callerAllowed(state: AppState, caller: Caller, need: Need): boolean {
  if (need === "public") return true;
  if (caller.role === "admin") return true;
  if (need === "admin") return false;
  if (caller.role === "staff") return need.startsWith("kitchen:");
  if (caller.role === "member" && caller.member) {
    const m = state.staff.find((x) => x.id === caller.member!.id && x.active);
    if (!m) return false;
    if (need === "member") return true;
    const perm = (need.startsWith("kitchen:") ? need.slice(8) : need) as Permission;
    return (state.rolePermissions[m.role] ?? []).includes(perm);
  }
  return false;
}

// ---------------------------------------------------------------- Helpers (also used by the UI)

export function activeSession(state: AppState, tableId: string): TableSession | undefined {
  return state.sessions.find((s) => s.tableId === tableId && s.status === "active");
}

export function lastSession(state: AppState, tableId: string): TableSession | undefined {
  const list = state.sessions.filter((s) => s.tableId === tableId);
  return list.sort((a, b) => b.openedAt - a.openedAt)[0];
}

/** Orders of a table/online session (cancelled orders excluded unless asked). */
export function sessionOrders(state: AppState, sessionId: string, includeCancelled = false): Order[] {
  return state.orders
    .filter((o) => o.sessionId === sessionId && (includeCancelled || o.status !== "cancelled"))
    .sort((a, b) => a.createdAt - b.createdAt);
}

export function onlineDeliveryFee(settings: Settings, channel: OrderChannel, subtotal: number): number {
  if (channel !== "delivery") return 0;
  if (settings.freeDeliveryAbove > 0 && subtotal >= settings.freeDeliveryAbove) return 0;
  return Math.max(0, settings.deliveryFee);
}

export function bookingSlots(settings: Settings): string[] {
  const toMin = (t: string) => {
    const [h, m] = t.split(":").map(Number);
    return (h || 0) * 60 + (m || 0);
  };
  const out: string[] = [];
  const step = Math.max(15, settings.bookingSlotMinutes || 30);
  for (let t = toMin(settings.bookingOpenTime); t <= toMin(settings.bookingLastTime); t += step) {
    out.push(`${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`);
  }
  return out;
}

const str = (v: unknown, max = 200): string => (typeof v === "string" ? v.trim().slice(0, max) : "");
const optStr = (v: unknown, max = 300): string | undefined => str(v, max) || undefined;
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : Number(v) || 0);

/** Re-price from the live menu, verify availability & ingredient stock. Never trusts prices/qty from the browser. */
function priceAndCheck(s: AppState, raw: unknown): CartLine[] {
  if (!Array.isArray(raw) || raw.length === 0) throw new ActionError("Your cart is empty.");
  if (raw.length > 60) throw new ActionError("Too many items in one order. Please split it.");
  const lines = raw as Partial<CartLine>[];
  const unavailable = lines.filter((l) => !s.menu.find((m) => m.id === l.itemId && m.inStock));
  if (unavailable.length) {
    throw new ActionError(`Sorry, now out of stock: ${unavailable.map((l) => str(l.name, 60) || "item").join(", ")}. Please remove and try again.`);
  }
  const priced: CartLine[] = lines.map((l) => {
    const item = s.menu.find((m) => m.id === l.itemId)!;
    const variant = l.variantId ? item.variants?.find((v) => v.id === l.variantId) : undefined;
    const qty = Math.round(num(l.qty));
    if (!(qty >= 1 && qty <= 50)) throw new ActionError("Please choose a quantity between 1 and 50.");
    const spice = (["Mild", "Medium", "Spicy", "Extra Spicy"] as const).includes(l.spice as "Mild") ? l.spice : undefined;
    return {
      lineId: str(l.lineId, 40) || uid("ln"),
      itemId: item.id,
      name: item.name,
      isVeg: item.isVeg,
      unitPrice: variant ? variant.price : item.price,
      variantId: variant?.id,
      variantName: variant?.name,
      qty,
      spice,
      note: optStr(l.note, 200),
    };
  });
  if (s.settings.autoStockFromInventory) {
    const short = shortages(s, priced);
    if (short.length) {
      throw new ActionError(`Sorry, not enough stock right now for this quantity (${short.join(", ")} running low). Please reduce the quantity or pick another dish.`);
    }
  }
  return priced;
}

function computeEta(state: AppState, lines: CartLine[]): number {
  const maxPrep = Math.max(5, ...lines.map((l) => state.menu.find((m) => m.id === l.itemId)?.prepTime ?? 10));
  const queue = state.orders.filter((o) => o.status === "received" || o.status === "preparing").length;
  return Math.round(maxPrep + Math.min(15, queue * 2));
}

function maybeCloseOnline(s: AppState, sessionId: string) {
  const ses = s.sessions.find((x) => x.id === sessionId);
  if (!ses || ses.tableId !== ONLINE_TABLE_ID || ses.status !== "active") return;
  const orders = s.orders.filter((o) => o.sessionId === sessionId && o.status !== "cancelled");
  const allDone = orders.every((o) => o.status === "served");
  if (orders.length === 0 || (allDone && ses.paymentStatus === "paid")) {
    ses.status = "closed";
    ses.closedAt = Date.now();
  }
}

function validTable(tableId: unknown) {
  const t = typeof tableId === "string" ? getTable(tableId) : undefined;
  if (!t) throw new ActionError("Invalid table. Please scan the QR code on your table again.");
  return t;
}

const PAY_MODES: PaymentMode[] = ["cash", "online", "counter"];
const payMode = (v: unknown): PaymentMode => (PAY_MODES.includes(v as PaymentMode) ? (v as PaymentMode) : "cash");

const NEXT_STATUS: Record<OrderStatus, OrderStatus | null> = {
  received: "preparing",
  preparing: "ready",
  ready: "served",
  served: null,
  cancelled: null,
};

// ---------------------------------------------------------------- Input types

export interface OnlineOrderInput {
  channel: "takeaway" | "delivery";
  customer: { name: string; phone: string; address?: string; landmark?: string; note?: string };
  lines: CartLine[];
  payment: PaymentMode; // online = UPI, cash = cash on delivery, counter = pay at pickup
}

export interface BookingInput {
  name: string;
  phone: string;
  date: string;
  time: string;
  guests: number;
  seating: Booking["seating"];
  occasion?: string;
  note?: string;
}

export interface StaffInput {
  name: string;
  role: StaffRole;
  phone?: string;
  /** Already hashed by the server (see /api/op): never stored in plain text. */
  pinHash?: string;
  tables: string[];
  active: boolean;
}

// ---------------------------------------------------------------- The operations

type OpFn = (s: AppState, args: any[], caller: Caller) => unknown; // eslint-disable-line @typescript-eslint/no-explicit-any
interface OpDef {
  need: Need;
  run: OpFn;
}

const byName = (caller: Caller, fallback: unknown) => caller.member?.name ?? (str(fallback, 40) || (caller.role === "admin" ? "Owner" : "Staff"));

export const OPS = {
  // ============ Customers (table QR)
  placeOrder: {
    need: "public",
    run: (s, [tableId, lines]): Order => {
      const table = validTable(tableId);
      const priced = priceAndCheck(s, lines);
      let session = activeSession(s, table.id);
      if (!session) {
        session = { id: uid("ses"), tableId: table.id, openedAt: Date.now(), status: "active", paymentStatus: "unpaid" };
        s.sessions.push(session);
      } else if (session.paymentStatus === "paid") {
        throw new ActionError("This table's bill is already settled. Please ask staff to open a new session.");
      }
      s.orderCounter += 1;
      const o: Order = {
        id: `DD-${s.orderCounter}`,
        tableId: table.id,
        sessionId: session.id,
        lines: priced,
        status: "received",
        etaMinutes: computeEta(s, priced),
        createdAt: Date.now(),
        channel: "dine-in",
      };
      o.stockDeducted = deductForOrder(s, priced, o.id);
      syncMenuWithStock(s);
      s.orders.push(o);
      if (session.paymentStatus === "requested") session.paymentStatus = "unpaid";
      return o;
    },
  },
  callWaiter: {
    need: "public",
    run: (s, [tableId, type]) => {
      const t = validTable(tableId);
      const kind = str(type, 40) as WaiterRequestType;
      if (!(["Need Water", "Cutlery", "Clean Table", "Need Help", "Bring Bill (Cash)"] as const).includes(kind)) throw new ActionError("Invalid request.");
      const dup = s.waiterRequests.find((r) => r.tableId === t.id && r.type === kind && !r.resolved);
      if (dup) {
        dup.createdAt = Date.now();
        return;
      }
      s.waiterRequests.push({ id: uid("wr"), tableId: t.id, type: kind, createdAt: Date.now(), resolved: false });
      if (s.waiterRequests.length > 400) s.waiterRequests = s.waiterRequests.filter((r) => !r.resolved || Date.now() - r.createdAt < 2 * 86400000);
    },
  },
  requestBill: {
    need: "public",
    run: (s, [tableId, mode]) => {
      const t = validTable(tableId);
      const session = activeSession(s, t.id);
      if (!session) throw new ActionError("No active orders on this table.");
      if (session.paymentStatus === "paid") return;
      const m = payMode(mode);
      session.paymentMode = m;
      session.paymentStatus = "requested";
      session.billRequestedAt = Date.now();
      if (m === "cash") s.waiterRequests.push({ id: uid("wr"), tableId: t.id, type: "Bring Bill (Cash)", createdAt: Date.now(), resolved: false });
    },
  },
  claimUpiPayment: {
    need: "public",
    run: (s, [tableId, upiRef]) => {
      const t = validTable(tableId);
      const session = activeSession(s, t.id);
      if (!session) throw new ActionError("No active session.");
      session.paymentMode = "online";
      if (session.paymentStatus !== "paid") session.paymentStatus = "requested";
      session.paymentClaimedAt = Date.now();
      session.paymentRef = optStr(upiRef, 60);
      session.billRequestedAt = session.billRequestedAt ?? Date.now();
    },
  },
  /** After a Razorpay checkout. A browser can't prove a payment, so staff confirm it (ref is checkable in Razorpay). */
  confirmOnlinePayment: {
    need: "public",
    run: (s, [tableId, , ref]) => {
      const t = validTable(tableId);
      const session = activeSession(s, t.id);
      if (!session) throw new ActionError("No active session.");
      session.paymentMode = "online";
      if (session.paymentStatus !== "paid") session.paymentStatus = "requested";
      session.paymentClaimedAt = Date.now();
      session.paymentRef = `Razorpay ${str(ref, 60)}`;
      session.billRequestedAt = session.billRequestedAt ?? Date.now();
    },
  },
  submitFeedback: {
    need: "public",
    run: (s, [fb]) => {
      const f = (fb ?? {}) as Record<string, unknown>;
      const t = validTable(f.tableId);
      const rate = (v: unknown) => Math.min(5, Math.max(1, Math.round(num(v)) || 5));
      s.feedback.push({
        id: uid("fb"),
        tableId: t.id,
        sessionId: optStr(f.sessionId, 40),
        food: rate(f.food),
        ambience: rate(f.ambience),
        service: rate(f.service),
        comment: optStr(f.comment, 500),
        createdAt: Date.now(),
      });
      if (s.feedback.length > 2000) s.feedback = s.feedback.slice(-2000);
    },
  },

  // ============ Customers (online orders & bookings) — only with the private order/booking token
  placeOnlineOrder: {
    need: "public",
    run: (s, [inp]): Order => {
      const input = (inp ?? {}) as OnlineOrderInput;
      const channel = input.channel === "delivery" ? "delivery" : "takeaway";
      const c = (input.customer ?? {}) as OnlineOrderInput["customer"];
      const name = str(c.name, 60);
      const phone = str(c.phone, 20).replace(/\D/g, "").slice(-10);
      if (name.length < 2) throw new ActionError("Please enter your name.");
      if (!/^[6-9]\d{9}$/.test(phone)) throw new ActionError("Please enter a valid 10-digit mobile number.");
      if (channel === "delivery" && str(c.address, 300).length < 10) throw new ActionError("Please enter your full delivery address.");
      const st = s.settings;
      if (channel === "delivery" && !st.deliveryEnabled) throw new ActionError("Delivery is not available right now. Please choose Takeaway.");
      if (channel === "takeaway" && !st.takeawayEnabled) throw new ActionError("Takeaway is not available right now.");
      const priced = priceAndCheck(s, input.lines);
      const subtotal = priced.reduce((a, l) => a + l.unitPrice * l.qty, 0);
      if (channel === "delivery" && subtotal < st.minDeliveryOrder) throw new ActionError(`Minimum order for delivery is ₹${st.minDeliveryOrder}.`);
      const session: TableSession = {
        id: uid("ses"),
        tableId: ONLINE_TABLE_ID,
        openedAt: Date.now(),
        status: "active",
        paymentStatus: "unpaid",
        paymentMode: payMode(input.payment),
      };
      s.sessions.push(session);
      s.orderCounter += 1;
      const o: Order = {
        id: `DD-${s.orderCounter}`,
        tableId: ONLINE_TABLE_ID,
        sessionId: session.id,
        lines: priced,
        status: "received",
        etaMinutes: computeEta(s, priced) + (channel === "delivery" ? 20 : 0),
        createdAt: Date.now(),
        channel,
        customer: {
          name,
          phone,
          address: channel === "delivery" ? str(c.address, 300) : undefined,
          landmark: optStr(c.landmark, 120),
          note: optStr(c.note, 300),
        },
        trackToken: uid("trk"),
        deliveryFee: onlineDeliveryFee(st, channel, subtotal),
      };
      o.stockDeducted = deductForOrder(s, priced, o.id);
      syncMenuWithStock(s);
      s.orders.push(o);
      return o;
    },
  },
  claimOnlinePayment: {
    need: "public",
    run: (s, [orderId, token, utr]) => {
      const o = s.orders.find((x) => x.id === orderId && typeof token === "string" && x.trackToken === token);
      if (!o) throw new ActionError("Order not found.");
      const ses = s.sessions.find((x) => x.id === o.sessionId);
      if (!ses || ses.paymentStatus === "paid") return;
      ses.paymentMode = "online";
      ses.paymentStatus = "requested";
      ses.paymentClaimedAt = Date.now();
      ses.paymentRef = optStr(utr, 60);
    },
  },
  /** Razorpay result for an online order — recorded for staff to confirm. */
  confirmOnlineOrderPayment: {
    need: "public",
    run: (s, [orderId, token, , ref]) => {
      const o = s.orders.find((x) => x.id === orderId && typeof token === "string" && x.trackToken === token);
      const ses = o && s.sessions.find((x) => x.id === o.sessionId);
      if (!ses) throw new ActionError("Order not found.");
      if (ses.paymentStatus === "paid") return;
      ses.paymentMode = "online";
      ses.paymentStatus = "requested";
      ses.paymentClaimedAt = Date.now();
      ses.paymentRef = `Razorpay ${str(ref, 60)}`;
    },
  },
  cancelOwnOnlineOrder: {
    need: "public",
    run: (s, [orderId, token]) => {
      const o = s.orders.find((x) => x.id === orderId && typeof token === "string" && x.trackToken === token);
      if (!o) throw new ActionError("Order not found.");
      if (o.status !== "received") throw new ActionError("The kitchen has already started your order. Please call the restaurant.");
      o.status = "cancelled";
      o.cancelledAt = Date.now();
      o.cancelReason = "Cancelled by customer";
      restoreForOrder(s, o.stockDeducted, o.id);
      o.stockDeducted = [];
      syncMenuWithStock(s);
      maybeCloseOnline(s, o.sessionId);
    },
  },
  createBooking: {
    need: "public",
    run: (s, [inp]): Booking => {
      const input = (inp ?? {}) as BookingInput;
      const name = str(input.name, 60);
      const phone = str(input.phone, 20).replace(/\D/g, "").slice(-10);
      if (name.length < 2) throw new ActionError("Please enter your name.");
      if (!/^[6-9]\d{9}$/.test(phone)) throw new ActionError("Please enter a valid 10-digit mobile number.");
      const st = s.settings;
      if (!st.bookingEnabled) throw new ActionError("Online booking is closed right now. Please call us.");
      const guests = Math.round(num(input.guests));
      if (!(guests >= 1 && guests <= st.bookingMaxGuests)) throw new ActionError(`For more than ${st.bookingMaxGuests} guests, please call us.`);
      const time = str(input.time, 5);
      const date = str(input.date, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new ActionError("Please pick a valid date.");
      if (!bookingSlots(st).includes(time)) throw new ActionError("Please pick a time from the list.");
      // Booking times are Indian time (IST, UTC+5:30), wherever the server runs.
      const when = new Date(`${date}T${time}:00+05:30`);
      if (Number.isNaN(when.getTime())) throw new ActionError("Please pick a valid date.");
      if (when.getTime() < Date.now() + 30 * 60000) throw new ActionError("Please choose a time at least 30 minutes from now.");
      if (when.getTime() > Date.now() + st.bookingAdvanceDays * 86400000) throw new ActionError(`Bookings open ${st.bookingAdvanceDays} days in advance.`);
      const dup = s.bookings.find((b) => b.phone === phone && b.date === date && b.time === time && ["pending", "confirmed"].includes(b.status));
      if (dup) throw new ActionError(`You already have booking ${dup.id} at this time.`);
      s.bookingCounter += 1;
      const b: Booking = {
        id: `BK-${s.bookingCounter}`,
        name,
        phone,
        date,
        time,
        guests,
        seating: (["table", "majlis", "any"] as const).includes(input.seating) ? input.seating : "any",
        occasion: optStr(input.occasion, 60),
        note: optStr(input.note, 300),
        status: "pending",
        createdAt: Date.now(),
        trackToken: uid("bk"),
      };
      s.bookings.push(b);
      return b;
    },
  },
  cancelOwnBooking: {
    need: "public",
    run: (s, [id, token]) => {
      const b = s.bookings.find((x) => x.id === id && typeof token === "string" && x.trackToken === token);
      if (!b) throw new ActionError("Booking not found.");
      if (!["pending", "confirmed"].includes(b.status)) throw new ActionError("This booking can no longer be cancelled online.");
      b.status = "cancelled";
      b.updatedAt = Date.now();
      b.note = [b.note, "Cancelled by guest"].filter(Boolean).join(" · ");
    },
  },

  // ============ Kitchen / waiters (shared staff PIN, Owner, or staff with permission)
  advanceOrder: {
    need: "kitchen:updateOrders",
    run: (s, [orderId]) => {
      const o = s.orders.find((x) => x.id === orderId);
      if (!o) return;
      const next = NEXT_STATUS[o.status];
      if (!next) return;
      o.status = next;
      const now = Date.now();
      if (next === "preparing") o.startedAt = now;
      if (next === "ready") o.readyAt = now;
      if (next === "served") {
        o.servedAt = now;
        maybeCloseOnline(s, o.sessionId);
      }
    },
  },
  setOrderStatus: {
    need: "kitchen:updateOrders",
    run: (s, [orderId, status]) => {
      const o = s.orders.find((x) => x.id === orderId);
      if (!o || !(status in NEXT_STATUS) || status === "cancelled") return;
      o.status = status as OrderStatus;
      const now = Date.now();
      if (status === "preparing" && !o.startedAt) o.startedAt = now;
      if (status === "ready" && !o.readyAt) o.readyAt = now;
      if (status === "served" && !o.servedAt) o.servedAt = now;
    },
  },
  resolveWaiterRequest: {
    need: "kitchen:resolveCalls",
    run: (s, [id]) => {
      const r = s.waiterRequests.find((x) => x.id === id);
      if (r) {
        r.resolved = true;
        r.resolvedAt = Date.now();
      }
    },
  },
  markSessionPaid: {
    need: "kitchen:collectPayments",
    run: (s, [sessionId, mode, amount]) => {
      const ses = s.sessions.find((x) => x.id === sessionId);
      if (!ses) return;
      ses.paymentMode = payMode(mode);
      ses.paymentStatus = "paid";
      ses.amountPaid = Math.max(0, num(amount));
      ses.paidAt = Date.now();
      maybeCloseOnline(s, ses.id);
      s.waiterRequests
        .filter((r) => r.tableId === ses.tableId && r.type === "Bring Bill (Cash)" && !r.resolved)
        .forEach((r) => {
          r.resolved = true;
          r.resolvedAt = Date.now();
        });
    },
  },

  // ============ Managers (by permission) & Owner
  closeSession: {
    need: "closeTables",
    run: (s, [sessionId]) => {
      const ses = s.sessions.find((x) => x.id === sessionId);
      if (!ses) return;
      s.orders
        .filter((o) => o.sessionId === sessionId && o.status !== "served" && o.status !== "cancelled")
        .forEach((o) => {
          o.status = "served";
          o.servedAt = o.servedAt ?? Date.now();
        });
      ses.status = "closed";
      ses.closedAt = Date.now();
    },
  },
  cancelOrder: {
    need: "cancelOrders",
    run: (s, [orderId, reason, by], caller) => {
      const o = s.orders.find((x) => x.id === orderId);
      if (!o || o.status === "cancelled" || o.status === "served") return;
      o.status = "cancelled";
      o.cancelledAt = Date.now();
      o.cancelReason = `${str(reason, 200) || "Cancelled"} (by ${byName(caller, by)})`;
      restoreForOrder(s, o.stockDeducted, o.id);
      o.stockDeducted = [];
      syncMenuWithStock(s);
      maybeCloseOnline(s, o.sessionId);
    },
  },
  toggleStock: {
    need: "menuStock",
    run: (s, [itemId]) => {
      const m = s.menu.find((x) => x.id === itemId);
      if (m) {
        m.inStock = !m.inStock;
        m.autoDisabled = false;
      }
    },
  },
  updateBooking: {
    need: "manageBookings",
    run: (s, [id, patch]) => {
      const b = s.bookings.find((x) => x.id === id);
      if (!b) return;
      const p = (patch ?? {}) as Partial<Booking>;
      if (p.status && ["pending", "confirmed", "seated", "completed", "cancelled", "no-show"].includes(p.status)) b.status = p.status;
      if ("tableId" in p) b.tableId = p.tableId && getTable(p.tableId) ? p.tableId : undefined;
      if ("note" in p) b.note = optStr(p.note, 300);
      b.updatedAt = Date.now();
    },
  },
  moveStock: {
    need: "inventoryStock",
    run: (s, [ingredientId, type, qty, note, by, costPerUnit], caller) => {
      const q = num(qty);
      if (!(q > 0)) throw new ActionError("Enter a quantity greater than 0.");
      if (type !== "purchase" && type !== "wastage") throw new ActionError("Invalid stock movement.");
      const ing = s.ingredients.find((i) => i.id === ingredientId);
      if (!ing) throw new ActionError("Ingredient not found.");
      const delta = type === "purchase" ? q : -q;
      ing.stock = Math.round((ing.stock + delta) * 10000) / 10000;
      if (type === "purchase" && num(costPerUnit) > 0) ing.costPerUnit = num(costPerUnit);
      logMove(s, { ingredientId: ing.id, type, qty: delta, note: optStr(note, 200), by: byName(caller, by) });
      syncMenuWithStock(s);
    },
  },
  setStockCount: {
    need: "inventoryStock",
    run: (s, [ingredientId, counted, by], caller) => {
      const c = num(counted);
      if (!(c >= 0)) throw new ActionError("Enter the counted quantity.");
      const ing = s.ingredients.find((i) => i.id === ingredientId);
      if (!ing) return;
      const diff = Math.round((c - ing.stock) * 10000) / 10000;
      if (diff === 0) return;
      ing.stock = c;
      logMove(s, { ingredientId: ing.id, type: "adjustment", qty: diff, note: "Stock count", by: byName(caller, by) });
      syncMenuWithStock(s);
    },
  },
  createTask: {
    need: "assignTasks",
    run: (s, [inp], caller) => {
      const input = (inp ?? {}) as Partial<StaffTask>;
      const title = str(input.title, 200);
      if (title.length < 2) throw new ActionError("Write what needs to be done.");
      s.tasks.push({
        id: uid("tsk"),
        title,
        notes: optStr(input.notes, 500),
        assigneeId: str(input.assigneeId, 40) || "role:waiter",
        priority: (["low", "normal", "high"] as const).includes(input.priority as "low") ? (input.priority as StaffTask["priority"]) : "normal",
        dueAt: input.dueAt ? num(input.dueAt) : undefined,
        createdBy: byName(caller, input.createdBy),
        createdAt: Date.now(),
        status: "todo",
      });
      if (s.tasks.length > 500) {
        const keepDone = s.tasks.filter((t) => t.status === "done").slice(-200);
        s.tasks = [...s.tasks.filter((t) => t.status !== "done"), ...keepDone];
      }
    },
  },
  setTaskStatus: {
    need: "member",
    run: (s, [id, status, by], caller) => {
      const t = s.tasks.find((x) => x.id === id);
      if (!t || !["todo", "doing", "done"].includes(status)) return;
      t.status = status as TaskStatus;
      if (status === "done") {
        t.doneAt = Date.now();
        t.doneBy = byName(caller, by);
      } else {
        t.doneAt = undefined;
        t.doneBy = undefined;
      }
    },
  },
  deleteTask: {
    need: "assignTasks",
    run: (s, [id]) => {
      s.tasks = s.tasks.filter((t) => t.id !== id);
    },
  },

  // ============ Owner only
  upsertMenuItem: {
    need: "admin",
    run: (s, [item]) => {
      const it = item as MenuItem;
      if (!it || typeof it.id !== "string" || !it.id) throw new ActionError("Invalid dish.");
      const idx = s.menu.findIndex((m) => m.id === it.id);
      if (idx >= 0) s.menu[idx] = it;
      else s.menu.push(it);
      if (!s.recipes.some((r) => r.itemId === it.id)) s.recipes.push({ itemId: it.id, batchQty: 1, ingredients: [] });
    },
  },
  deleteMenuItem: {
    need: "admin",
    run: (s, [itemId]) => {
      s.menu = s.menu.filter((m) => m.id !== itemId);
      s.recipes = s.recipes.filter((r) => r.itemId !== itemId);
    },
  },
  updateSettings: {
    need: "admin",
    run: (s, [patch]) => {
      s.settings = { ...s.settings, ...((patch ?? {}) as Partial<Settings>) };
    },
  },
  markReportSent: {
    need: "admin",
    run: (s, [day]) => {
      const d = str(day, 10);
      if (d && !s.reportsSent.includes(d)) s.reportsSent.push(d);
      s.reportsSent = s.reportsSent.slice(-60);
    },
  },
  resetDemoData: {
    need: "admin",
    run: (s, [keepMenuAndSettings]) => {
      const fresh = createInitialState();
      if (keepMenuAndSettings) {
        fresh.menu = s.menu;
        fresh.settings = s.settings;
        fresh.orderCounter = s.orderCounter;
        fresh.ingredients = s.ingredients;
        fresh.recipes = s.recipes;
        fresh.staff = s.staff;
        fresh.rolePermissions = s.rolePermissions;
        fresh.bookingCounter = s.bookingCounter;
      }
      Object.assign(s, fresh);
    },
  },
  upsertIngredient: {
    need: "admin",
    run: (s, [ing]) => {
      const x = ing as Ingredient;
      if (!x || typeof x.id !== "string") throw new ActionError("Invalid ingredient.");
      const i = s.ingredients.findIndex((y) => y.id === x.id);
      if (i >= 0) s.ingredients[i] = { ...s.ingredients[i], ...x, stock: s.ingredients[i].stock };
      else s.ingredients.push(x);
      syncMenuWithStock(s);
    },
  },
  deleteIngredient: {
    need: "admin",
    run: (s, [id]) => {
      s.ingredients = s.ingredients.filter((i) => i.id !== id);
      s.recipes = s.recipes.map((r) => ({ ...r, ingredients: r.ingredients.filter((x) => x.ingredientId !== id) }));
      syncMenuWithStock(s);
    },
  },
  saveRecipe: {
    need: "admin",
    run: (s, [recipe]) => {
      const r = recipe as Recipe;
      if (!r || !(r.batchQty > 0)) throw new ActionError("Batch size must be at least 1.");
      const clean: Recipe = {
        ...r,
        ingredients: (r.ingredients ?? []).filter((i) => i.qty > 0 && s.ingredients.some((x) => x.id === i.ingredientId)),
        updatedAt: Date.now(),
      };
      const i = s.recipes.findIndex((x) => x.itemId === r.itemId);
      if (i >= 0) s.recipes[i] = clean;
      else s.recipes.push(clean);
      syncMenuWithStock(s);
    },
  },
  saveStaff: {
    need: "admin",
    run: (s, [id, inp, newId]) => {
      const input = (inp ?? {}) as StaffInput;
      const name = str(input.name, 60);
      if (name.length < 2) throw new ActionError("Enter the staff member's name.");
      const staffId = (typeof id === "string" && id) || str(newId, 40);
      if (!staffId) throw new ActionError("Invalid staff member.");
      const existing = s.staff.find((x) => x.id === staffId);
      if (!existing && !input.pinHash) throw new ActionError("Set a 4–6 digit PIN for the new staff member.");
      if (s.staff.some((x) => x.id !== staffId && x.name.toLowerCase() === name.toLowerCase())) {
        throw new ActionError("Another staff member already has this name.");
      }
      const role: StaffRole = input.role === "manager" ? "manager" : "waiter";
      const tables = (Array.isArray(input.tables) ? input.tables : []).filter((t) => getTable(t));
      const phone = optStr(input.phone, 20);
      if (existing) {
        Object.assign(existing, { name, role, phone, tables, active: Boolean(input.active) });
        if (input.pinHash) existing.pinHash = input.pinHash;
      } else {
        s.staff.push({ id: staffId, name, role, phone, pinHash: input.pinHash!, active: Boolean(input.active), tables, createdAt: Date.now() });
      }
    },
  },
  deleteStaff: {
    need: "admin",
    run: (s, [id]) => {
      s.staff = s.staff.filter((x) => x.id !== id);
      s.tasks = s.tasks.filter((t) => t.assigneeId !== id || t.status === "done");
    },
  },
  setRolePermissions: {
    need: "admin",
    run: (s, [role, perms]) => {
      if (role !== "manager" && role !== "waiter") return;
      s.rolePermissions[role as StaffRole] = [...new Set(Array.isArray(perms) ? (perms as Permission[]) : [])];
    },
  },
} satisfies Record<string, OpDef>;

export type OpName = keyof typeof OPS;

export function isOpName(v: unknown): v is OpName {
  return typeof v === "string" && Object.prototype.hasOwnProperty.call(OPS, v);
}

/** SHA-256 of the staff PIN, salted with the staff id. Works in browsers and Node 18+. */
export async function hashPin(staffId: string, pin: string): Promise<string> {
  const data = new TextEncoder().encode(`dubai-dhaba:${staffId}:${pin}`);
  const buf = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
