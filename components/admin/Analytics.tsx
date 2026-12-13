"use client";

import { useMemo, useState } from "react";
import { Banknote, Copy, IndianRupee, MessageCircle, Receipt, Send, ShoppingBag, Smartphone, Star, Store, TrendingUp } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { computeDailyReport } from "@/lib/analytics";
import { CATEGORIES } from "@/lib/menu-data";
import { postWhatsApp } from "@/lib/notify";
import type { AppState } from "@/lib/types";
import { cn, dateKey, formatINR, formatTime, waLink } from "@/lib/utils";
import { formatDailyReport } from "@/lib/whatsapp-format";

export function Analytics({ state }: { state: AppState }) {
  const toast = useToast();
  const [day, setDay] = useState(dateKey());
  const r = useMemo(() => computeDailyReport(state, day), [state, day]);
  const text = useMemo(() => formatDailyReport(r, state.settings), [r, state.settings]);
  const [sending, setSending] = useState(false);

  const split = [
    { key: "online" as const, label: "UPI / Online", icon: Smartphone, color: "bg-emerald-700" },
    { key: "cash" as const, label: "Cash", icon: Banknote, color: "bg-gold-400" },
    { key: "counter" as const, label: "Counter", icon: Store, color: "bg-charcoal-600" },
  ];
  const splitTotal = split.reduce((s, x) => s + r.paymentSplit[x.key].amount, 0);
  const maxHour = Math.max(1, ...r.hourly.map((h) => h.revenue));
  const hours = r.hourly.filter((h) => h.hour >= 11 || h.hour <= 1);
  const maxDish = Math.max(1, ...r.topDishes.map((d) => d.qty));
  const recentFeedback = state.feedback.filter((f) => dateKey(f.createdAt) === day).slice(-6).reverse();

  const sendApi = async () => {
    setSending(true);
    const res = await postWhatsApp("daily-report", text, state.settings.ownerWhatsapp);
    setSending(false);
    if (res.sent) toast("success", "Report sent via WhatsApp API", res.provider);
    else if (res.reason === "not_configured") toast("info", "WhatsApp API not configured", "Use the green wa.me button, or add API keys in .env");
    else toast("error", "WhatsApp API error", res.reason);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast("success", "Report copied");
    } catch {
      toast("error", "Couldn't copy");
    }
  };

  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap items-center gap-3 p-3">
        <h2 className="font-display text-lg font-bold text-emerald-900">Sales Analytics</h2>
        <input type="date" className="input ml-auto w-auto" value={day} max={dateKey()} onChange={(e) => setDay(e.target.value || dateKey())} />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={IndianRupee} label={day === dateKey() ? "Today's revenue" : "Revenue"} value={formatINR(r.grossRevenue)} sub={`Net ${formatINR(r.netSales)} + GST ${formatINR(r.gstCollected)}`} big />
        <Kpi icon={ShoppingBag} label="Total orders" value={r.totalOrders} sub={`${r.itemsSold} items · ${r.tablesServed} tables`} />
        <Kpi icon={TrendingUp} label="Avg order value" value={formatINR(r.avgOrderValue)} sub={r.avgPrepMinutes !== null ? `Avg kitchen time ${r.avgPrepMinutes} min` : "—"} />
        <Kpi icon={Receipt} label="Collected" value={formatINR(r.collected)} sub={r.pendingAmount > 0 ? `Pending ${formatINR(r.pendingAmount)}` : "All settled"} warn={r.pendingAmount > 0} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="card p-4">
          <h3 className="mb-3 font-bold text-emerald-900">Payment mode split</h3>
          <div className="mb-4 flex h-4 overflow-hidden rounded-full bg-charcoal-100">
            {split.map((s) => (
              <div key={s.key} className={s.color} style={{ width: `${splitTotal ? (r.paymentSplit[s.key].amount / splitTotal) * 100 : 0}%` }} />
            ))}
          </div>
          <ul className="space-y-2.5">
            {split.map((s) => {
              const v = r.paymentSplit[s.key];
              const Icon = s.icon;
              return (
                <li key={s.key} className="flex items-center gap-3 text-sm">
                  <span className={cn("h-3 w-3 rounded-sm", s.color)} />
                  <Icon className="h-4 w-4 text-charcoal-400" />
                  <span className="flex-1">{s.label}</span>
                  <span className="text-xs text-charcoal-400">{v.count} bills</span>
                  <span className="w-24 text-right font-bold">{formatINR(v.amount)}</span>
                  <span className="w-10 text-right text-xs text-charcoal-400">{splitTotal ? Math.round((v.amount / splitTotal) * 100) : 0}%</span>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="card p-4 lg:col-span-2">
          <h3 className="mb-3 font-bold text-emerald-900">Top-selling dishes</h3>
          {r.topDishes.length === 0 ? (
            <p className="py-6 text-center text-sm text-charcoal-400">No sales on this day yet.</p>
          ) : (
            <ul className="space-y-2">
              {r.topDishes.map((d, i) => (
                <li key={d.name} className="flex items-center gap-3 text-sm">
                  <span className={cn("flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold", i < 3 ? "bg-gold-400 text-emerald-950" : "bg-charcoal-100")}>{i + 1}</span>
                  <span className="w-48 truncate sm:w-64">{d.name}</span>
                  <span className="relative h-2.5 flex-1 overflow-hidden rounded-full bg-charcoal-100">
                    <span className="absolute inset-y-0 left-0 rounded-full bg-emerald-700" style={{ width: `${(d.qty / maxDish) * 100}%` }} />
                  </span>
                  <span className="w-12 text-right font-bold">{d.qty}</span>
                  <span className="hidden w-24 text-right text-charcoal-600 sm:block">{formatINR(d.revenue)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="card p-4 lg:col-span-2">
          <h3 className="mb-3 font-bold text-emerald-900">Revenue by hour</h3>
          <div className="flex h-40 items-end gap-1">
            {hours.map((h) => (
              <div key={h.hour} className="group flex flex-1 flex-col items-center gap-1">
                <div className="relative flex w-full flex-1 items-end">
                  <div
                    className="w-full rounded-t bg-gradient-to-t from-emerald-800 to-emerald-600 transition group-hover:from-gold-500 group-hover:to-gold-300"
                    style={{ height: `${(h.revenue / maxHour) * 100}%`, minHeight: h.revenue ? 4 : 0 }}
                    title={`${h.hour}:00 — ${formatINR(h.revenue)} · ${h.orders} orders`}
                  />
                </div>
                <span className="text-[9px] text-charcoal-400">{h.hour % 12 === 0 ? 12 : h.hour % 12}{h.hour < 12 ? "a" : "p"}</span>
              </div>
            ))}
          </div>
          <h3 className="mb-2 mt-5 font-bold text-emerald-900">Sales by category</h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {r.categorySales.map((c) => (
              <div key={c.category} className="rounded-xl bg-charcoal-50 p-2.5">
                <p className="truncate text-[11px] text-charcoal-600">{CATEGORIES.find((x) => x.id === c.category)?.name ?? c.category}</p>
                <p className="font-bold text-emerald-900">{formatINR(c.amount)}</p>
              </div>
            ))}
            {r.categorySales.length === 0 && <p className="col-span-full text-sm text-charcoal-400">—</p>}
          </div>
        </section>

        <section className="card p-4">
          <h3 className="mb-3 flex items-center gap-2 font-bold text-emerald-900">
            <Star className="h-4 w-4 fill-gold-400 text-gold-400" /> Guest feedback
          </h3>
          {r.feedback.count === 0 ? (
            <p className="py-4 text-center text-sm text-charcoal-400">No feedback on this day.</p>
          ) : (
            <>
              <p className="font-display text-4xl font-extrabold text-emerald-900">
                {r.feedback.overall}
                <span className="text-base text-charcoal-400">/5</span>
              </p>
              <p className="mb-3 text-xs text-charcoal-400">{r.feedback.count} ratings</p>
              {(["food", "ambience", "service"] as const).map((k) => (
                <div key={k} className="mb-1.5 flex items-center gap-2 text-sm">
                  <span className="w-20 capitalize">{k}</span>
                  <span className="relative h-2 flex-1 rounded-full bg-charcoal-100">
                    <span className="absolute inset-y-0 left-0 rounded-full bg-gold-400" style={{ width: `${(r.feedback[k] / 5) * 100}%` }} />
                  </span>
                  <span className="w-8 text-right font-bold">{r.feedback[k]}</span>
                </div>
              ))}
              <ul className="mt-3 space-y-2">
                {recentFeedback
                  .filter((f) => f.comment)
                  .map((f) => (
                    <li key={f.id} className="rounded-xl bg-charcoal-50 p-2 text-xs">
                      <b>{f.tableId}</b> · {formatTime(f.createdAt)} · {((f.food + f.ambience + f.service) / 3).toFixed(1)}★
                      <p className="text-charcoal-600">&ldquo;{f.comment}&rdquo;</p>
                    </li>
                  ))}
              </ul>
            </>
          )}
        </section>
      </div>

      <section className="card p-4">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h3 className="flex items-center gap-2 font-bold text-emerald-900">
            <MessageCircle className="h-5 w-5 text-[#25D366]" /> WhatsApp Daily Sales Report
          </h3>
          <div className="ml-auto flex flex-wrap gap-2">
            <button className="btn-ghost" onClick={copy}>
              <Copy className="h-4 w-4" /> Copy
            </button>
            <button className="btn-ghost" onClick={sendApi} disabled={sending}>
              <Send className="h-4 w-4" /> {sending ? "Sending…" : "Send via API"}
            </button>
            <a href={waLink(state.settings.ownerWhatsapp, text)} target="_blank" rel="noopener noreferrer" className="btn bg-[#25D366] text-white hover:bg-[#1fb457]">
              <MessageCircle className="h-4 w-4" /> Send Report on WhatsApp
            </a>
          </div>
        </div>
        <pre className="max-h-80 overflow-auto whitespace-pre-wrap rounded-xl bg-[#ECE5DD] p-4 font-sans text-sm text-charcoal-900">{text}</pre>
        <p className="mt-2 text-xs text-charcoal-400">
          &ldquo;Send Report on WhatsApp&rdquo; opens WhatsApp with the report pre-filled for {state.settings.ownerWhatsapp} — no paid API required. Automatic sending at closing time ({state.settings.closingTime}) is configured in Settings.
        </p>
      </section>
    </div>
  );
}

function Kpi({
  icon: Icon,
  label,
  value,
  sub,
  big,
  warn,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: React.ReactNode;
  sub?: string;
  big?: boolean;
  warn?: boolean;
}) {
  return (
    <div className={cn("card p-4", big && "bg-emerald-900 text-white ring-emerald-900")}>
      <p className={cn("flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide", big ? "text-gold-300" : "text-charcoal-400")}>
        <Icon className="h-3.5 w-3.5" /> {label}
      </p>
      <p className={cn("mt-1 font-display text-2xl font-extrabold", big ? "text-white" : "text-emerald-900")}>{value}</p>
      {sub && <p className={cn("text-xs", big ? "text-white/60" : warn ? "font-semibold text-red-600" : "text-charcoal-400")}>{sub}</p>}
    </div>
  );
}
