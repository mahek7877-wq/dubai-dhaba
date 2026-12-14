import type { DailyReport } from "./analytics";
import type { Order, Settings } from "./types";
import { computeBill, formatINR, formatTime, lineLabel, linesSubtotal } from "./utils";

/** WhatsApp-formatted (*bold*, _italic_) message for a new order. */
export function formatOrderMessage(order: Order, settings: Settings): string {
  const bill = computeBill(linesSubtotal(order.lines), settings.gstRate);
  const lines = order.lines
    .map((l) => {
      const extras = [l.spice ? `🌶 ${l.spice}` : "", l.note ? `📝 ${l.note}` : ""].filter(Boolean).join(" · ");
      return `• ${l.qty} × ${lineLabel(l)} — ${formatINR(l.unitPrice * l.qty)}${extras ? `\n   ${extras}` : ""}`;
    })
    .join("\n");
  const fee = order.deliveryFee ?? 0;
  const where =
    order.channel === "delivery" ? "🛵 *DELIVERY*" : order.channel === "takeaway" ? "🥡 *TAKEAWAY*" : `*Table:* ${order.tableId}`;
  const cust = order.customer
    ? [
        `👤 ${order.customer.name} · 📞 ${order.customer.phone}`,
        order.customer.address ? `📍 ${order.customer.address}${order.customer.landmark ? ` (Near ${order.customer.landmark})` : ""}` : "",
        order.customer.note ? `📝 ${order.customer.note}` : "",
      ].filter(Boolean)
    : [];
  return [
    `🔔 *New Order — ${settings.restaurantName}*`,
    `*Order:* ${order.id}   ${where}`,
    ...cust,
    `*Time:* ${formatTime(order.createdAt)}   *ETA:* ${order.etaMinutes} min`,
    "",
    lines,
    "",
    `Subtotal: ${formatINR(bill.subtotal)}`,
    `GST (${settings.gstRate}%): ${formatINR(bill.gst)}`,
    ...(fee ? [`Delivery: ${formatINR(fee)}`] : []),
    `*Total: ${formatINR(bill.total + fee)}*`,
  ].join("\n");
}

export function formatDailyReport(r: DailyReport, settings: Settings): string {
  const date = new Date(`${r.day}T00:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  const top = r.topDishes.length
    ? r.topDishes.slice(0, 5).map((d, i) => `${i + 1}. ${d.name} — ${d.qty} sold`).join("\n")
    : "No sales yet";
  const p = r.paymentSplit;
  return [
    `📊 *${settings.restaurantName} — Daily Sales Report*`,
    `🗓 ${date}`,
    "",
    `💰 *Total Revenue:* ${formatINR(r.grossRevenue)}`,
    `🧾 Net Sales (excl. GST): ${formatINR(r.netSales)}`,
    `🏛 GST Collected: ${formatINR(r.gstCollected)}`,
    `📦 Orders: ${r.totalOrders}  |  Items: ${r.itemsSold}`,
    `🍽 Dine-in: ${r.channelSplit.dineIn.count} (${formatINR(r.channelSplit.dineIn.amount)})  |  🥡 Takeaway: ${r.channelSplit.takeaway.count} (${formatINR(r.channelSplit.takeaway.amount)})  |  🛵 Delivery: ${r.channelSplit.delivery.count} (${formatINR(r.channelSplit.delivery.amount)})`,
    r.cancelledOrders ? `❌ Cancelled orders: ${r.cancelledOrders}` : "",
    `📈 Avg Order Value: ${formatINR(r.avgOrderValue)}`,
    "",
    `*Payments Collected: ${formatINR(r.collected)}*`,
    `• UPI/Online: ${formatINR(p.online.amount)} (${p.online.count})`,
    `• Cash at Table: ${formatINR(p.cash.amount)} (${p.cash.count})`,
    `• Pay at Counter: ${formatINR(p.counter.amount)} (${p.counter.count})`,
    r.pendingAmount > 0 ? `⚠️ Pending: ${formatINR(r.pendingAmount)}` : "✅ No pending payments",
    "",
    `🏆 *Top Dishes*`,
    top,
    "",
    r.feedback.count
      ? `⭐ Feedback: ${r.feedback.overall}/5 from ${r.feedback.count} guests (Food ${r.feedback.food}, Ambience ${r.feedback.ambience}, Service ${r.feedback.service})`
      : "⭐ No feedback received today",
    r.avgPrepMinutes !== null ? `⏱ Avg kitchen time: ${r.avgPrepMinutes} min` : "",
    "",
    `— ${settings.restaurantName}, Ravet BRT Road, Pune`,
  ]
    .filter((l, i, arr) => !(l === "" && arr[i - 1] === ""))
    .join("\n");
}
