import type { AppState, PaymentMode } from "./types";
import { computeBill, isSameDay, linesSubtotal, round2 } from "./utils";

export interface DailyReport {
  day: string;
  totalOrders: number;
  itemsSold: number;
  netSales: number; // before GST
  gstCollected: number;
  grossRevenue: number; // incl. GST, all orders placed that day
  collected: number; // payments marked paid
  pendingAmount: number;
  avgOrderValue: number;
  tablesServed: number;
  paymentSplit: Record<PaymentMode, { count: number; amount: number }>;
  topDishes: { name: string; qty: number; revenue: number }[];
  categorySales: { category: string; amount: number }[];
  avgPrepMinutes: number | null;
  feedback: { count: number; food: number; ambience: number; service: number; overall: number };
  hourly: { hour: number; orders: number; revenue: number }[];
  channelSplit: { dineIn: { count: number; amount: number }; takeaway: { count: number; amount: number }; delivery: { count: number; amount: number } };
  cancelledOrders: number;
  deliveryFees: number;
}

export function computeDailyReport(state: AppState, day: string): DailyReport {
  const rate = state.settings.gstRate;
  const dayOrders = state.orders.filter((o) => isSameDay(o.createdAt, day));
  const orders = dayOrders.filter((o) => o.status !== "cancelled");
  const channelSplit: DailyReport["channelSplit"] = {
    dineIn: { count: 0, amount: 0 },
    takeaway: { count: 0, amount: 0 },
    delivery: { count: 0, amount: 0 },
  };
  let deliveryFees = 0;
  let net = 0;
  let items = 0;
  const dish = new Map<string, { name: string; qty: number; revenue: number }>();
  const cat = new Map<string, number>();
  const hourly = Array.from({ length: 24 }, (_, hour) => ({ hour, orders: 0, revenue: 0 }));
  const prepTimes: number[] = [];

  for (const o of orders) {
    const sub = linesSubtotal(o.lines);
    net += sub;
    const h = new Date(o.createdAt).getHours();
    hourly[h].orders += 1;
    const orderTotal = computeBill(sub, rate).total + (o.deliveryFee ?? 0);
    hourly[h].revenue += orderTotal;
    deliveryFees += o.deliveryFee ?? 0;
    const ch = o.channel === "takeaway" ? channelSplit.takeaway : o.channel === "delivery" ? channelSplit.delivery : channelSplit.dineIn;
    ch.count += 1;
    ch.amount += orderTotal;
    if (o.readyAt) prepTimes.push((o.readyAt - o.createdAt) / 60000);
    for (const l of o.lines) {
      items += l.qty;
      const key = l.variantName ? `${l.name} (${l.variantName})` : l.name;
      const d = dish.get(key) ?? { name: key, qty: 0, revenue: 0 };
      d.qty += l.qty;
      d.revenue += l.qty * l.unitPrice;
      dish.set(key, d);
      const menuItem = state.menu.find((m) => m.id === l.itemId);
      const c = menuItem?.category ?? "other";
      cat.set(c, (cat.get(c) ?? 0) + l.qty * l.unitPrice);
    }
  }

  const sessionIds = new Set(orders.map((o) => o.sessionId));
  const split: DailyReport["paymentSplit"] = {
    online: { count: 0, amount: 0 },
    cash: { count: 0, amount: 0 },
    counter: { count: 0, amount: 0 },
  };
  let collected = 0;
  let grossFromSessions = 0;
  for (const sid of sessionIds) {
    const ses = state.sessions.find((s) => s.id === sid);
    const sesOrders = orders.filter((o) => o.sessionId === sid);
    const bill = computeBill(sesOrders.reduce((s, o) => s + linesSubtotal(o.lines), 0), rate);
    const fees = sesOrders.reduce((s, o) => s + (o.deliveryFee ?? 0), 0);
    grossFromSessions += bill.total + fees;
    if (ses?.paymentStatus === "paid" && ses.paymentMode) {
      const amt = ses.amountPaid ?? bill.total + fees;
      split[ses.paymentMode].count += 1;
      split[ses.paymentMode].amount += amt;
      collected += amt;
    }
  }

  const fb = state.feedback.filter((f) => isSameDay(f.createdAt, day));
  const avg = (k: "food" | "ambience" | "service") => (fb.length ? round2(fb.reduce((s, f) => s + f[k], 0) / fb.length) : 0);
  const food = avg("food");
  const ambience = avg("ambience");
  const service = avg("service");

  const gst = computeBill(net, rate).gst;
  return {
    day,
    totalOrders: orders.length,
    itemsSold: items,
    netSales: round2(net),
    gstCollected: gst,
    grossRevenue: round2(grossFromSessions),
    collected: round2(collected),
    pendingAmount: round2(Math.max(0, grossFromSessions - collected)),
    avgOrderValue: orders.length ? round2(grossFromSessions / orders.length) : 0,
    tablesServed: sessionIds.size,
    paymentSplit: split,
    topDishes: [...dish.values()].sort((a, b) => b.qty - a.qty || b.revenue - a.revenue).slice(0, 10),
    categorySales: [...cat.entries()].map(([category, amount]) => ({ category, amount: round2(amount) })).sort((a, b) => b.amount - a.amount),
    avgPrepMinutes: prepTimes.length ? round2(prepTimes.reduce((a, b) => a + b, 0) / prepTimes.length) : null,
    feedback: { count: fb.length, food, ambience, service, overall: fb.length ? round2((food + ambience + service) / 3) : 0 },
    hourly,
    channelSplit: {
      dineIn: { ...channelSplit.dineIn, amount: round2(channelSplit.dineIn.amount) },
      takeaway: { ...channelSplit.takeaway, amount: round2(channelSplit.takeaway.amount) },
      delivery: { ...channelSplit.delivery, amount: round2(channelSplit.delivery.amount) },
    },
    cancelledOrders: dayOrders.length - orders.length,
    deliveryFees: round2(deliveryFees),
  };
}
