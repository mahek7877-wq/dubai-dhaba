"use client";

/**
 * Actions used by the UI. With the database configured, every change is sent to the server
 * (/api/op), which checks who is logged in before changing anything. In local demo mode the
 * same recipes (lib/ops.ts) run in this browser.
 */
import { commit, getAdapter, isRemote } from "./store";
import { ActionError, hashPin, OPS, type BookingInput, type OnlineOrderInput, type OpName } from "./ops";
import type { Booking, Feedback, Ingredient, MenuItem, Order, OrderStatus, PaymentMode, Permission, Recipe, Settings, StaffMember, StaffRole, StaffTask, TaskStatus, WaiterRequestType } from "./types";
import { uid } from "./utils";
import { notifyNewOrder } from "./notify";

export { ActionError, activeSession, bookingSlots, hashPin, lastSession, onlineDeliveryFee, sessionOrders } from "./ops";
export type { BookingInput, OnlineOrderInput } from "./ops";

async function run<T>(op: OpName, ...args: unknown[]): Promise<T> {
  if (isRemote()) {
    let res: Response;
    try {
      res = await fetch("/api/op", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op, args }),
        cache: "no-store",
      });
    } catch {
      throw new ActionError("No internet connection. Please try again.");
    }
    const data = (await res.json().catch(() => ({}))) as { result?: T; error?: string };
    if (!res.ok) {
      if (res.status === 401 || res.status === 403) throw new ActionError(data.error ?? "Please log in again to do this.");
      throw new ActionError(data.error ?? "Couldn't save. Please check your internet and try again.");
    }
    void getAdapter().refreshNow?.();
    return data.result as T;
  }
  return commit((s) => OPS[op].run(s, args as never[], { role: "admin" }) as T);
}

// ---------------------------------------------------------------- Customers
export async function placeOrder(tableId: string, lines: import("./types").CartLine[]): Promise<Order> {
  const o = await run<Order>("placeOrder", tableId, lines);
  if (!isRemote()) void notifyNewOrder(o);
  return o;
}
export const callWaiter = (tableId: string, type: WaiterRequestType) => run<void>("callWaiter", tableId, type);
export const requestBill = (tableId: string, mode: PaymentMode) => run<void>("requestBill", tableId, mode);
export const claimUpiPayment = (tableId: string, upiRef: string) => run<void>("claimUpiPayment", tableId, upiRef);
export const confirmOnlinePayment = (tableId: string, amount: number, ref: string) => run<void>("confirmOnlinePayment", tableId, amount, ref);
export const submitFeedback = (fb: Omit<Feedback, "id" | "createdAt">) => run<void>("submitFeedback", fb);

export async function placeOnlineOrder(input: OnlineOrderInput): Promise<Order> {
  const o = await run<Order>("placeOnlineOrder", input);
  if (!isRemote()) void notifyNewOrder(o);
  return o;
}
export const claimOnlinePayment = (orderId: string, token: string, utr: string) => run<void>("claimOnlinePayment", orderId, token, utr);
export const confirmOnlineOrderPayment = (orderId: string, token: string, amount: number, ref: string) =>
  run<void>("confirmOnlineOrderPayment", orderId, token, amount, ref);
export const cancelOwnOnlineOrder = (orderId: string, token: string) => run<void>("cancelOwnOnlineOrder", orderId, token);
export const createBooking = (input: BookingInput) => run<Booking>("createBooking", input);
export const cancelOwnBooking = (id: string, token: string) => run<void>("cancelOwnBooking", id, token);

// ---------------------------------------------------------------- Kitchen / staff
export const advanceOrder = (orderId: string) => run<void>("advanceOrder", orderId);
export const setOrderStatus = (orderId: string, status: OrderStatus) => run<void>("setOrderStatus", orderId, status);
export const resolveWaiterRequest = (id: string) => run<void>("resolveWaiterRequest", id);
export const markSessionPaid = (sessionId: string, mode: PaymentMode, amount: number) => run<void>("markSessionPaid", sessionId, mode, amount);
export const closeSession = (sessionId: string) => run<void>("closeSession", sessionId);
export const cancelOrder = (orderId: string, reason: string, by = "Owner") => run<void>("cancelOrder", orderId, reason, by);
export const toggleStock = (itemId: string) => run<void>("toggleStock", itemId);
export const updateBooking = (id: string, patch: Partial<Pick<Booking, "status" | "tableId" | "note">>) => run<void>("updateBooking", id, patch);
export const moveStock = (ingredientId: string, type: "purchase" | "wastage", qty: number, note: string, by: string, costPerUnit?: number) =>
  run<void>("moveStock", ingredientId, type, qty, note, by, costPerUnit);
export const setStockCount = (ingredientId: string, counted: number, by: string) => run<void>("setStockCount", ingredientId, counted, by);
export const createTask = (input: Omit<StaffTask, "id" | "createdAt" | "status">) => run<void>("createTask", input);
export const setTaskStatus = (id: string, status: TaskStatus, by: string) => run<void>("setTaskStatus", id, status, by);
export const deleteTask = (id: string) => run<void>("deleteTask", id);

// ---------------------------------------------------------------- Owner
export const upsertMenuItem = (item: MenuItem) => run<void>("upsertMenuItem", item);
export const deleteMenuItem = (itemId: string) => run<void>("deleteMenuItem", itemId);
export const updateSettings = (patch: Partial<Settings>) => run<void>("updateSettings", patch);
export const markReportSent = (day: string) => run<void>("markReportSent", day);
export const resetDemoData = (keepMenuAndSettings: boolean) => run<void>("resetDemoData", keepMenuAndSettings);
export const upsertIngredient = (ing: Ingredient) => run<void>("upsertIngredient", ing);
export const deleteIngredient = (id: string) => run<void>("deleteIngredient", id);
export const saveRecipe = (recipe: Recipe) => run<void>("saveRecipe", recipe);
export const deleteStaff = (id: string) => run<void>("deleteStaff", id);
export const setRolePermissions = (role: StaffRole, perms: Permission[]) => run<void>("setRolePermissions", role, perms);

export interface StaffInput {
  name: string;
  role: StaffRole;
  phone?: string;
  pin?: string;
  tables: string[];
  active: boolean;
}

export async function saveStaff(id: string | null, input: StaffInput): Promise<void> {
  if (input.pin !== undefined && input.pin !== "" && !/^\d{4,6}$/.test(input.pin)) throw new ActionError("PIN must be 4–6 digits.");
  if (!id && !input.pin) throw new ActionError("Set a 4–6 digit PIN for the new staff member.");
  if (isRemote()) {
    // The server hashes the PIN; it is never stored or shown in plain text.
    await run<void>("saveStaff", id, input);
    return;
  }
  const staffId = id ?? uid("stf");
  const pinHash = input.pin ? await hashPin(staffId, input.pin) : undefined;
  const { pin: _pin, ...rest } = input;
  void _pin;
  await run<void>("saveStaff", staffId, { ...rest, pinHash }, staffId);
}

/** Staff app login with the member's own PIN. Returns the member (without the PIN hash). */
export async function staffLogin(staffId: string, pin: string): Promise<Omit<StaffMember, "pinHash">> {
  if (isRemote()) {
    const res = await fetch("/api/staff/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ staffId, pin }),
    }).catch(() => null);
    if (!res) throw new ActionError("No internet connection. Please try again.");
    const data = (await res.json().catch(() => ({}))) as { member?: Omit<StaffMember, "pinHash">; error?: string };
    if (!res.ok || !data.member) throw new ActionError(data.error ?? "Login failed.");
    await getAdapter().reauth?.();
    return data.member;
  }
  const hash = await hashPin(staffId, pin);
  return commit((s) => {
    const m = s.staff.find((x) => x.id === staffId);
    if (!m || !m.active) throw new ActionError("This staff account is not active.");
    if (m.pinHash !== hash) throw new ActionError("Wrong PIN. Please try again.");
    m.lastLoginAt = Date.now();
    const { pinHash: _h, ...pub } = m;
    void _h;
    return pub;
  });
}

export async function staffLogout(): Promise<void> {
  if (isRemote()) {
    await fetch("/api/staff/login", { method: "DELETE" }).catch(() => null);
    await getAdapter().reauth?.();
  }
}
