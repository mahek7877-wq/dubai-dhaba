"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { BellRing, CheckCheck, ChefHat, Clock, Flame, Maximize, RotateCcw, Utensils, Volume2, VolumeX } from "lucide-react";
import { LogoMark } from "@/components/Logo";
import { LockButton } from "@/components/LockButton";
import { advanceOrder, setOrderStatus } from "@/lib/actions";
import { getTable, KDS_LATE_MIN, KDS_WARN_MIN } from "@/lib/config";
import { playNewOrderChime, unlockAudio } from "@/lib/sound";
import { useAppState, useNow } from "@/lib/store";
import type { Order, OrderStatus } from "@/lib/types";
import { cn, formatElapsed, formatTime, isOnlineOrder, isOpenOrder, lineLabel, orderPlace } from "@/lib/utils";

const COLUMNS: { key: OrderStatus; title: string; action: string; color: string }[] = [
  { key: "received", title: "New Orders", action: "Start Preparing", color: "bg-sky-500" },
  { key: "preparing", title: "Preparing", action: "Mark Ready", color: "bg-gold-400" },
  { key: "ready", title: "Ready to Serve", action: "Served", color: "bg-emerald-500" },
];

export function KitchenDisplay() {
  const state = useAppState();
  const now = useNow(1000);
  const [soundOn, setSoundOn] = useState(false);
  const [flash, setFlash] = useState<Set<string>>(new Set());
  const seen = useRef<Set<string> | null>(null);

  const orders = useMemo(() => (state ? state.orders.filter((o) => isOpenOrder(o)).sort((a, b) => a.createdAt - b.createdAt) : []), [state]);
  const recentlyServed = useMemo(
    () => (state ? state.orders.filter((o) => o.status === "served" && o.servedAt && now - o.servedAt < 30 * 60000).sort((a, b) => (b.servedAt ?? 0) - (a.servedAt ?? 0)).slice(0, 6) : []),
    [state, now],
  );

  // Detect new orders → chime + highlight
  useEffect(() => {
    if (!state) return;
    const ids = new Set(state.orders.map((o) => o.id));
    if (seen.current === null) {
      seen.current = ids;
      return;
    }
    const fresh = state.orders.filter((o) => !seen.current!.has(o.id) && o.status === "received").map((o) => o.id);
    seen.current = ids;
    if (fresh.length) {
      if (soundOn) playNewOrderChime();
      setFlash((f) => new Set([...f, ...fresh]));
      setTimeout(() => setFlash((f) => new Set([...f].filter((x) => !fresh.includes(x)))), 8000);
    }
  }, [state, soundOn]);

  const enableSound = async () => {
    const ok = await unlockAudio();
    setSoundOn(ok);
    if (ok) playNewOrderChime();
  };

  const fullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.();
  };

  if (!state) return <div className="min-h-screen bg-charcoal-950" />;

  const late = orders.filter((o) => (now - o.createdAt) / 60000 >= KDS_LATE_MIN).length;

  return (
    <div className="min-h-screen bg-charcoal-950 text-white">
      <header className="flex flex-wrap items-center gap-3 border-b border-white/10 bg-charcoal-900 px-4 py-3">
        <LogoMark className="h-9 w-9" />
        <div>
          <p className="font-display text-lg font-bold leading-none text-gold-300">Dubai Dhaba · Kitchen</p>
          <p className="text-xs text-white/50">Live Kitchen Display System</p>
        </div>
        <div className="ml-auto flex items-center gap-2 text-sm">
          <Stat label="Active" value={orders.length} />
          <Stat label="New" value={orders.filter((o) => o.status === "received").length} tone="sky" />
          <Stat label="Late" value={late} tone={late ? "red" : undefined} />
          <span className="hidden font-mono text-2xl font-bold tabular-nums text-white/90 sm:block">
            {new Date(now).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true })}
          </span>
          <button onClick={soundOn ? () => setSoundOn(false) : enableSound} className={cn("btn px-3", soundOn ? "bg-emerald-700 text-white" : "animate-pulseRing bg-gold-400 text-emerald-950")}>
            {soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            <span className="hidden sm:inline">{soundOn ? "Sound on" : "Enable sound"}</span>
          </button>
          <button onClick={fullscreen} className="btn bg-white/10 px-3 text-white" title="Full screen">
            <Maximize className="h-4 w-4" />
          </button>
          <LockButton />
        </div>
      </header>

      <div className="grid gap-4 p-4 lg:grid-cols-3">
        {COLUMNS.map((col) => {
          const list = orders.filter((o) => o.status === col.key);
          return (
            <section key={col.key} className="min-h-[200px] rounded-2xl bg-charcoal-900/60 p-3 ring-1 ring-white/5">
              <h2 className="mb-3 flex items-center gap-2 px-1 text-sm font-bold uppercase tracking-wider text-white/70">
                <span className={cn("h-2.5 w-2.5 rounded-full", col.color)} />
                {col.title}
                <span className="ml-auto rounded-full bg-white/10 px-2 py-0.5 text-xs">{list.length}</span>
              </h2>
              <div className="space-y-3">
                {list.length === 0 && <p className="py-10 text-center text-sm text-white/30">No orders</p>}
                {list.map((o) => (
                  <TicketCard key={o.id} order={o} now={now} action={col.action} flash={flash.has(o.id)} />
                ))}
              </div>
            </section>
          );
        })}
      </div>

      {recentlyServed.length > 0 && (
        <div className="px-4 pb-6">
          <p className="mb-2 text-xs font-bold uppercase tracking-wider text-white/40">Recently served (tap to recall)</p>
          <div className="flex flex-wrap gap-2">
            {recentlyServed.map((o) => (
              <button
                key={o.id}
                onClick={() => setOrderStatus(o.id, "ready")}
                className="flex items-center gap-2 rounded-xl bg-white/5 px-3 py-2 text-sm text-white/70 ring-1 ring-white/10 hover:bg-white/10"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <b className="text-white">{orderPlace(o)}</b> {o.id} · {o.servedAt ? formatTime(o.servedAt) : ""}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: "sky" | "red" }) {
  return (
    <span className={cn("rounded-xl px-3 py-1.5 text-center", tone === "red" ? "bg-red-600" : tone === "sky" ? "bg-sky-600/30" : "bg-white/10")}>
      <span className="block text-lg font-extrabold leading-none">{value}</span>
      <span className="block text-[10px] uppercase tracking-wider text-white/60">{label}</span>
    </span>
  );
}

function TicketCard({ order, now, action, flash }: { order: Order; now: number; action: string; flash: boolean }) {
  const [busy, setBusy] = useState(false);
  const elapsedMin = (now - order.createdAt) / 60000;
  const level = elapsedMin >= KDS_LATE_MIN ? "late" : elapsedMin >= KDS_WARN_MIN ? "warn" : "ok";
  const table = getTable(order.tableId);
  const items = order.lines.reduce((s, l) => s + l.qty, 0);

  const go = async () => {
    setBusy(true);
    try {
      await advanceOrder(order.id);
    } finally {
      setBusy(false);
    }
  };

  return (
    <article
      className={cn(
        "overflow-hidden rounded-2xl bg-white text-charcoal-900 shadow-lg ring-4 transition",
        level === "late" ? "ring-red-500" : level === "warn" ? "ring-yellow-400" : "ring-transparent",
        flash && "animate-pulseRing",
      )}
    >
      <div
        className={cn(
          "flex items-center justify-between px-4 py-2.5",
          level === "late" ? "bg-red-600 text-white" : level === "warn" ? "bg-yellow-400 text-charcoal-950" : "bg-emerald-900 text-white",
        )}
      >
        <div className="flex items-center gap-3">
          {isOnlineOrder(order) ? (
            <span className="rounded-lg bg-white/15 px-2 py-1 font-display text-xl font-extrabold leading-none">
              {order.channel === "delivery" ? "🛵 DELIVERY" : "🥡 TAKEAWAY"}
            </span>
          ) : (
            <span className="font-display text-3xl font-extrabold leading-none">{order.tableId}</span>
          )}
          <span className="text-xs leading-tight opacity-80">
            {isOnlineOrder(order) ? order.customer?.name ?? "Online" : table?.kind === "majlis" ? "Majlis" : "Table"}
            <br />
            <span className="font-mono font-semibold">{order.id}</span>
          </span>
        </div>
        <div className="text-right">
          <span className="flex items-center gap-1 font-mono text-2xl font-extrabold tabular-nums">
            {level === "late" ? <Flame className="h-5 w-5" /> : <Clock className="h-5 w-5" />}
            {formatElapsed(now - order.createdAt)}
          </span>
          <span className="text-[11px] opacity-80">
            {formatTime(order.createdAt)} · ETA {order.etaMinutes}m
          </span>
        </div>
      </div>
      <ul className="divide-y divide-charcoal-100 px-4 py-1">
        {order.lines.map((l) => (
          <li key={l.lineId} className="py-2">
            <div className="flex items-start gap-3">
              <span className="flex h-8 min-w-8 items-center justify-center rounded-lg bg-charcoal-900 px-1.5 text-lg font-extrabold text-gold-300">{l.qty}</span>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 text-base font-bold leading-snug">
                  <span className={l.isVeg ? "veg-mark" : "nonveg-mark"} />
                  {lineLabel(l)}
                </p>
                {(l.spice || l.note) && (
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {l.spice && l.spice !== "Medium" && <span className="chip bg-red-100 text-red-700">🌶 {l.spice}</span>}
                    {l.note && <span className="chip bg-yellow-100 text-sm font-bold text-yellow-900">📝 {l.note}</span>}
                  </div>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>
      <div className="flex items-center gap-2 border-t border-charcoal-100 bg-charcoal-50 px-3 py-2.5">
        <span className="text-xs font-semibold text-charcoal-600">
          <Utensils className="mr-1 inline h-3.5 w-3.5" />
          {items} item{items > 1 ? "s" : ""}
        </span>
        <button
          onClick={go}
          disabled={busy}
          className={cn(
            "btn ml-auto px-5 py-3 text-base",
            order.status === "received" && "bg-sky-600 text-white hover:bg-sky-700",
            order.status === "preparing" && "bg-gold-400 text-emerald-950 hover:bg-gold-300",
            order.status === "ready" && "bg-emerald-700 text-white hover:bg-emerald-600",
          )}
        >
          {order.status === "received" ? <ChefHat className="h-5 w-5" /> : order.status === "preparing" ? <BellRing className="h-5 w-5" /> : <CheckCheck className="h-5 w-5" />}
          {action}
        </button>
      </div>
    </article>
  );
}
