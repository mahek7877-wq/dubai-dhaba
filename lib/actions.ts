"use client";

import { commit } from "./store";
import { createInitialState, getTable, ONLINE_TABLE_ID } from "./config";
import { deductForOrder, logMove, restoreForOrder, shortages, syncMenuWithStock } from "./inventory";
import type {
  AppState,
  Booking,
  CartLine,
  Feedback,
  Ingredient,
  MenuItem,
  OnlineCustomer,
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
import { notifyNewOrder } from "./notify";

export class ActionError extends Error {}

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

/** Re-price from the live menu, verify availability & ingredient stock. Throws ActionError. */
function priceAndCheck(s: AppState, lines: CartLine[]): CartLine[] {
  const unavailable = lines.filter((l) => !s.menu.find((m) => m.id === l.itemId && m.inStock));
  if (unavailable.length) {
    throw new ActionError(`Sorry, now out of stock: ${unavailable.map((l) => l.name).join(", ")}. Please remove and try again.`);
  }
  const priced = lines.map((l) => {
    const item = s.menu.find((m) => m.id === l.itemId)!;
    const variant = l.variantId ? item.variants?.find((v) => v.id === l.variantId) : undefined;
    return { ...l, name: item.name, isVeg: item.isVeg, unitPrice: variant ? variant.price : item.price, variantName: variant?.name ?? l.variantName };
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
  cancelled: null,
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
    if (next === "served") {
      o.servedAt = now;
      maybeCloseOnline(s, o.sessionId);
    }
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
    maybeCloseOnline(s, ses.id);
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
    if (m) {
      m.inStock = !m.inStock;
      m.autoDisabled = false;
    }
  });
}

export async function upsertMenuItem(item: MenuItem): Promise<void> {
  await commit((s) => {
    const idx = s.menu.findIndex((m) => m.id === item.id);
    if (idx >= 0) s.menu[idx] = item;
    else s.menu.push(item);
    if (!s.recipes.some((r) => r.itemId === item.id)) s.recipes.push({ itemId: item.id, batchQty: 1, ingredients: [] });
  });
}

export async function deleteMenuItem(itemId: string): Promise<void> {
  await commit((s) => {
    s.menu = s.menu.filter((m) => m.id !== itemId);
    s.recipes = s.recipes.filter((r) => r.itemId !== itemId);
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
      fresh.ingredients = s.ingredients;
      fresh.recipes = s.recipes;
      fresh.staff = s.staff;
      fresh.rolePermissions = s.rolePermissions;
      fresh.bookingCounter = s.bookingCounter;
    }
    Object.assign(s, fresh);
  });
}

// ================================================================ Online orders (delivery / takeaway)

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

export function onlineDeliveryFee(settings: Settings, channel: OrderChannel, subtotal: number): number {
  if (channel !== "delivery") return 0;
  if (settings.freeDeliveryAbove > 0 && subtotal >= settings.freeDeliveryAbove) return 0;
  return Math.max(0, settings.deliveryFee);
}

export interface OnlineOrderInput {
  channel: "takeaway" | "delivery";
  customer: OnlineCustomer;
  lines: CartLine[];
  payment: PaymentMode; // online = UPI, cash = cash on delivery, counter = pay at pickup
}

export async function placeOnlineOrder(input: OnlineOrderInput): Promise<Order> {
  const name = input.customer.name.trim();
  const phone = input.customer.phone.replace(/\D/g, "").slice(-10);
  if (name.length < 2) throw new ActionError("Please enter your name.");
  if (!/^[6-9]\d{9}$/.test(phone)) throw new ActionError("Please enter a valid 10-digit mobile number.");
  if (input.channel === "delivery" && (input.customer.address ?? "").trim().length < 10) throw new ActionError("Please enter your full delivery address.");
  if (!input.lines.length) throw new ActionError("Your cart is empty.");

  const order = await commit((s) => {
    const st = s.settings;
    if (input.channel === "delivery" && !st.deliveryEnabled) throw new ActionError("Delivery is not available right now. Please choose Takeaway.");
    if (input.channel === "takeaway" && !st.takeawayEnabled) throw new ActionError("Takeaway is not available right now.");
    const priced = priceAndCheck(s, input.lines);
    const subtotal = priced.reduce((a, l) => a + l.unitPrice * l.qty, 0);
    if (input.channel === "delivery" && subtotal < st.minDeliveryOrder) {
      throw new ActionError(`Minimum order for delivery is ₹${st.minDeliveryOrder}.`);
    }
    const session: TableSession = {
      id: uid("ses"),
      tableId: ONLINE_TABLE_ID,
      openedAt: Date.now(),
      status: "active",
      paymentStatus: "unpaid",
      paymentMode: input.payment,
    };
    s.sessions.push(session);
    s.orderCounter += 1;
    const o: Order = {
      id: `DD-${s.orderCounter}`,
      tableId: ONLINE_TABLE_ID,
      sessionId: session.id,
      lines: priced,
      status: "received",
      etaMinutes: computeEta(s, priced) + (input.channel === "delivery" ? 20 : 0),
      createdAt: Date.now(),
      channel: input.channel,
      customer: {
        name,
        phone,
        address: input.channel === "delivery" ? input.customer.address?.trim() : undefined,
        landmark: input.customer.landmark?.trim() || undefined,
        note: input.customer.note?.trim() || undefined,
      },
      trackToken: uid("trk"),
      deliveryFee: onlineDeliveryFee(st, input.channel, subtotal),
    };
    o.stockDeducted = deductForOrder(s, priced, o.id);
    syncMenuWithStock(s);
    s.orders.push(o);
    return o;
  });
  void notifyNewOrder(order);
  return order;
}

export async function claimOnlinePayment(orderId: string, token: string, utr: string): Promise<void> {
  await commit((s) => {
    const o = s.orders.find((x) => x.id === orderId && x.trackToken === token);
    if (!o) throw new ActionError("Order not found.");
    const ses = s.sessions.find((x) => x.id === o.sessionId);
    if (!ses || ses.paymentStatus === "paid") return;
    ses.paymentMode = "online";
    ses.paymentStatus = "requested";
    ses.paymentClaimedAt = Date.now();
    ses.paymentRef = utr.trim() || undefined;
  });
}

export async function confirmOnlineOrderPayment(orderId: string, token: string, amount: number, ref: string): Promise<void> {
  await commit((s) => {
    const o = s.orders.find((x) => x.id === orderId && x.trackToken === token);
    const ses = o && s.sessions.find((x) => x.id === o.sessionId);
    if (!ses) throw new ActionError("Order not found.");
    ses.paymentMode = "online";
    ses.paymentStatus = "paid";
    ses.paymentRef = ref;
    ses.amountPaid = amount;
    ses.paidAt = Date.now();
    maybeCloseOnline(s, ses.id);
  });
}

export async function cancelOrder(orderId: string, reason: string, by = "Owner"): Promise<void> {
  await commit((s) => {
    const o = s.orders.find((x) => x.id === orderId);
    if (!o || o.status === "cancelled" || o.status === "served") return;
    o.status = "cancelled";
    o.cancelledAt = Date.now();
    o.cancelReason = `${reason || "Cancelled"} (by ${by})`;
    restoreForOrder(s, o.stockDeducted, o.id);
    o.stockDeducted = [];
    syncMenuWithStock(s);
    maybeCloseOnline(s, o.sessionId);
  });
}

/** Customer cancels their own online order — only before the kitchen starts. */
export async function cancelOwnOnlineOrder(orderId: string, token: string): Promise<void> {
  await commit((s) => {
    const o = s.orders.find((x) => x.id === orderId && x.trackToken === token);
    if (!o) throw new ActionError("Order not found.");
    if (o.status !== "received") throw new ActionError("The kitchen has already started your order. Please call the restaurant.");
    o.status = "cancelled";
    o.cancelledAt = Date.now();
    o.cancelReason = "Cancelled by customer";
    restoreForOrder(s, o.stockDeducted, o.id);
    o.stockDeducted = [];
    syncMenuWithStock(s);
    maybeCloseOnline(s, o.sessionId);
  });
}

// ================================================================ Table bookings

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

export async function createBooking(input: BookingInput): Promise<Booking> {
  const name = input.name.trim();
  const phone = input.phone.replace(/\D/g, "").slice(-10);
  if (name.length < 2) throw new ActionError("Please enter your name.");
  if (!/^[6-9]\d{9}$/.test(phone)) throw new ActionError("Please enter a valid 10-digit mobile number.");
  return commit((s) => {
    const st = s.settings;
    if (!st.bookingEnabled) throw new ActionError("Online booking is closed right now. Please call us.");
    if (!(input.guests >= 1 && input.guests <= st.bookingMaxGuests)) throw new ActionError(`For more than ${st.bookingMaxGuests} guests, please call us.`);
    if (!bookingSlots(st).includes(input.time)) throw new ActionError("Please pick a time from the list.");
    const when = new Date(`${input.date}T${input.time}:00`);
    if (Number.isNaN(when.getTime())) throw new ActionError("Please pick a valid date.");
    if (when.getTime() < Date.now() + 30 * 60000) throw new ActionError("Please choose a time at least 30 minutes from now.");
    if (when.getTime() > Date.now() + st.bookingAdvanceDays * 86400000) throw new ActionError(`Bookings open ${st.bookingAdvanceDays} days in advance.`);
    const dup = s.bookings.find((b) => b.phone === phone && b.date === input.date && b.time === input.time && ["pending", "confirmed"].includes(b.status));
    if (dup) throw new ActionError(`You already have booking ${dup.id} at this time.`);
    s.bookingCounter += 1;
    const b: Booking = {
      id: `BK-${s.bookingCounter}`,
      name,
      phone,
      date: input.date,
      time: input.time,
      guests: Math.round(input.guests),
      seating: input.seating,
      occasion: input.occasion?.trim() || undefined,
      note: input.note?.trim().slice(0, 300) || undefined,
      status: "pending",
      createdAt: Date.now(),
      trackToken: uid("bk"),
    };
    s.bookings.push(b);
    return b;
  });
}

export async function updateBooking(id: string, patch: Partial<Pick<Booking, "status" | "tableId" | "note">>): Promise<void> {
  await commit((s) => {
    const b = s.bookings.find((x) => x.id === id);
    if (!b) return;
    Object.assign(b, patch, { updatedAt: Date.now() });
  });
}

export async function cancelOwnBooking(id: string, token: string): Promise<void> {
  await commit((s) => {
    const b = s.bookings.find((x) => x.id === id && x.trackToken === token);
    if (!b) throw new ActionError("Booking not found.");
    if (!["pending", "confirmed"].includes(b.status)) throw new ActionError("This booking can no longer be cancelled online.");
    b.status = "cancelled";
    b.updatedAt = Date.now();
    b.note = [b.note, "Cancelled by guest"].filter(Boolean).join(" · ");
  });
}

// ================================================================ Inventory

export async function upsertIngredient(ing: Ingredient): Promise<void> {
  await commit((s) => {
    const i = s.ingredients.findIndex((x) => x.id === ing.id);
    if (i >= 0) s.ingredients[i] = { ...s.ingredients[i], ...ing, stock: s.ingredients[i].stock };
    else s.ingredients.push(ing);
    syncMenuWithStock(s);
  });
}

export async function deleteIngredient(id: string): Promise<void> {
  await commit((s) => {
    s.ingredients = s.ingredients.filter((i) => i.id !== id);
    s.recipes = s.recipes.map((r) => ({ ...r, ingredients: r.ingredients.filter((x) => x.ingredientId !== id) }));
    syncMenuWithStock(s);
  });
}

export async function moveStock(ingredientId: string, type: "purchase" | "wastage", qty: number, note: string, by: string, costPerUnit?: number): Promise<void> {
  if (!(qty > 0)) throw new ActionError("Enter a quantity greater than 0.");
  await commit((s) => {
    const ing = s.ingredients.find((i) => i.id === ingredientId);
    if (!ing) throw new ActionError("Ingredient not found.");
    const delta = type === "purchase" ? qty : -qty;
    ing.stock = Math.round((ing.stock + delta) * 10000) / 10000;
    if (type === "purchase" && costPerUnit && costPerUnit > 0) ing.costPerUnit = costPerUnit;
    logMove(s, { ingredientId, type, qty: delta, note: note.trim() || undefined, by });
    syncMenuWithStock(s);
  });
}

/** Physical stock count: sets the stock to what's actually on the shelf and logs the difference. */
export async function setStockCount(ingredientId: string, counted: number, by: string): Promise<void> {
  if (!(counted >= 0)) throw new ActionError("Enter the counted quantity.");
  await commit((s) => {
    const ing = s.ingredients.find((i) => i.id === ingredientId);
    if (!ing) return;
    const diff = Math.round((counted - ing.stock) * 10000) / 10000;
    if (diff === 0) return;
    ing.stock = counted;
    logMove(s, { ingredientId, type: "adjustment", qty: diff, note: "Stock count", by });
    syncMenuWithStock(s);
  });
}

export async function saveRecipe(recipe: Recipe): Promise<void> {
  if (!(recipe.batchQty > 0)) throw new ActionError("Batch size must be at least 1.");
  await commit((s) => {
    const clean: Recipe = {
      ...recipe,
      ingredients: recipe.ingredients.filter((i) => i.qty > 0 && s.ingredients.some((x) => x.id === i.ingredientId)),
      updatedAt: Date.now(),
    };
    const i = s.recipes.findIndex((r) => r.itemId === recipe.itemId);
    if (i >= 0) s.recipes[i] = clean;
    else s.recipes.push(clean);
    syncMenuWithStock(s);
  });
}

// ================================================================ Staff & tasks

export async function hashPin(staffId: string, pin: string): Promise<string> {
  const data = new TextEncoder().encode(`dubai-dhaba:${staffId}:${pin}`);
  const buf = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export interface StaffInput {
  name: string;
  role: StaffRole;
  phone?: string;
  pin?: string;
  tables: string[];
  active: boolean;
}

export async function saveStaff(id: string | null, input: StaffInput): Promise<void> {
  const name = input.name.trim();
  if (name.length < 2) throw new ActionError("Enter the staff member's name.");
  if (input.pin !== undefined && input.pin !== "" && !/^\d{4,6}$/.test(input.pin)) throw new ActionError("PIN must be 4–6 digits.");
  const staffId = id ?? uid("stf");
  const pinHash = input.pin ? await hashPin(staffId, input.pin) : undefined;
  if (!id && !pinHash) throw new ActionError("Set a 4–6 digit PIN for the new staff member.");
  await commit((s) => {
    const existing = s.staff.find((x) => x.id === staffId);
    if (s.staff.some((x) => x.id !== staffId && x.name.toLowerCase() === name.toLowerCase())) {
      throw new ActionError("Another staff member already has this name.");
    }
    const tables = input.tables.filter((t) => getTable(t));
    if (existing) {
      Object.assign(existing, { name, role: input.role, phone: input.phone?.trim() || undefined, tables, active: input.active });
      if (pinHash) existing.pinHash = pinHash;
    } else {
      s.staff.push({ id: staffId, name, role: input.role, phone: input.phone?.trim() || undefined, pinHash: pinHash!, active: input.active, tables, createdAt: Date.now() });
    }
  });
}

export async function deleteStaff(id: string): Promise<void> {
  await commit((s) => {
    s.staff = s.staff.filter((x) => x.id !== id);
    s.tasks = s.tasks.filter((t) => t.assigneeId !== id || t.status === "done");
  });
}

export async function setRolePermissions(role: StaffRole, perms: Permission[]): Promise<void> {
  await commit((s) => {
    s.rolePermissions[role] = [...new Set(perms)];
  });
}

export async function staffLogin(staffId: string, pin: string): Promise<StaffMember> {
  const hash = await hashPin(staffId, pin);
  return commit((s) => {
    const m = s.staff.find((x) => x.id === staffId);
    if (!m || !m.active) throw new ActionError("This staff account is not active.");
    if (m.pinHash !== hash) throw new ActionError("Wrong PIN. Please try again.");
    m.lastLoginAt = Date.now();
    return { ...m };
  });
}

export async function createTask(input: Omit<StaffTask, "id" | "createdAt" | "status">): Promise<void> {
  if (input.title.trim().length < 2) throw new ActionError("Write what needs to be done.");
  await commit((s) => {
    s.tasks.push({ ...input, title: input.title.trim(), notes: input.notes?.trim() || undefined, id: uid("tsk"), createdAt: Date.now(), status: "todo" });
    if (s.tasks.length > 500) {
      const keepDone = s.tasks.filter((t) => t.status === "done").slice(-200);
      s.tasks = [...s.tasks.filter((t) => t.status !== "done"), ...keepDone];
    }
  });
}

export async function setTaskStatus(id: string, status: TaskStatus, by: string): Promise<void> {
  await commit((s) => {
    const t = s.tasks.find((x) => x.id === id);
    if (!t) return;
    t.status = status;
    if (status === "done") {
      t.doneAt = Date.now();
      t.doneBy = by;
    } else {
      t.doneAt = undefined;
      t.doneBy = undefined;
    }
  });
}

export async function deleteTask(id: string): Promise<void> {
  await commit((s) => {
    s.tasks = s.tasks.filter((t) => t.id !== id);
  });
}
