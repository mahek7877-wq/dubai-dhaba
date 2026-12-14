"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { BellRing, ChefHat, Clock, Plus, QrCode, Receipt, Search, ShoppingBag, Star, Wifi, X } from "lucide-react";
import { Logo } from "@/components/Logo";
import { useToast } from "@/components/ui/Toast";
import { activeSession, lastSession, placeOrder, sessionOrders } from "@/lib/actions";
import { getTable } from "@/lib/config";
import { CATEGORIES } from "@/lib/menu-data";
import { useAppState } from "@/lib/store";
import type { CartLine, MenuItem, Order } from "@/lib/types";
import { cn, computeBill, formatINR, linesSubtotal } from "@/lib/utils";
import { BillSheet } from "./BillSheet";
import { ItemSheet } from "./ItemSheet";
import { TagChip, VegMark } from "./MenuBits";
import { OrderConfirmation, OrdersSheet } from "./OrdersSheet";
import { CartSheet, FeedbackSheet, WaiterSheet, WifiSheet } from "./Sheets";

type Sheet = null | "cart" | "orders" | "bill" | "waiter" | "wifi" | "feedback";
const RECENT_PAID_WINDOW_MS = 20 * 60 * 1000;

export function CustomerApp({ tableParam }: { tableParam: string | null }) {
  const table = getTable(tableParam);
  const state = useAppState();
  const toast = useToast();

  const [vegOnly, setVegOnly] = useState(false);
  const [query, setQuery] = useState("");
  const [activeCat, setActiveCat] = useState<string>(CATEGORIES[0].id);
  const [selected, setSelected] = useState<MenuItem | null>(null);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [cart, setCartState] = useState<CartLine[]>([]);
  const [placing, setPlacing] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});
  const cartKey = table ? `dubai-dhaba:cart:${table.id}` : "";

  // Cart persists per device + table
  useEffect(() => {
    if (!cartKey) return;
    try {
      const raw = localStorage.getItem(cartKey);
      if (raw) setCartState(JSON.parse(raw) as CartLine[]);
    } catch {}
  }, [cartKey]);
  const setCart = (fn: (l: CartLine[]) => CartLine[]) =>
    setCartState((prev) => {
      const next = fn(prev);
      try {
        localStorage.setItem(cartKey, JSON.stringify(next));
      } catch {}
      return next;
    });

  // Session resolution: active session, or a just-paid one (so guests see receipt + feedback)
  const session = useMemo(() => {
    if (!state || !table) return undefined;
    const act = activeSession(state, table.id);
    if (act) return act;
    const last = lastSession(state, table.id);
    if (last && last.paymentStatus === "paid" && last.closedAt && Date.now() - last.closedAt < RECENT_PAID_WINDOW_MS) return last;
    return undefined;
  }, [state, table]);
  const orders: Order[] = useMemo(() => (state && session ? sessionOrders(state, session.id) : []), [state, session]);
  const activeOrders = orders.filter((o) => o.status !== "served");

  // Drop cart items that went out of stock
  useEffect(() => {
    if (!state) return;
    const oos = cart.filter((l) => !state.menu.find((m) => m.id === l.itemId && m.inStock));
    if (oos.length) {
      setCart((ls) => ls.filter((l) => !oos.some((o) => o.lineId === l.lineId)));
      toast("info", "Item no longer available", `${oos.map((o) => o.name).join(", ")} removed from cart.`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.menu]);

  // Auto-open feedback once a session is paid
  useEffect(() => {
    if (!session || session.paymentStatus !== "paid") return;
    const k = `dubai-dhaba:feedback-prompted:${session.id}`;
    try {
      if (localStorage.getItem(k)) return;
    } catch {}
    const t = setTimeout(() => {
      try {
        localStorage.setItem(k, "1");
      } catch {}
      setSheet("feedback");
    }, 1200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.id, session?.paymentStatus]);

  const filtered = useMemo(() => {
    if (!state) return [];
    const q = query.trim().toLowerCase();
    return state.menu.filter(
      (m) =>
        (!vegOnly || m.isVeg) &&
        (!q || m.name.toLowerCase().includes(q) || m.description.toLowerCase().includes(q) || m.tags.some((t) => t.toLowerCase().includes(q))),
    );
  }, [state, vegOnly, query]);

  if (!state) return <Loading />;
  if (!table) return <BrowseMenu state={state} vegOnly={vegOnly} setVegOnly={setVegOnly} query={query} setQuery={setQuery} filtered={filtered} />;

  const settings = state.settings;
  const cartCount = cart.reduce((s, l) => s + l.qty, 0);
  const cartTotal = computeBill(linesSubtotal(cart), settings.gstRate).total;
  const confirmOrder = confirmId ? state.orders.find((o) => o.id === confirmId) ?? null : null;
  const qtyInCart = (id: string) => cart.filter((l) => l.itemId === id).reduce((s, l) => s + l.qty, 0);

  const addLine = (line: CartLine) => {
    setCart((ls) => {
      const same = ls.find(
        (l) => l.itemId === line.itemId && l.variantId === line.variantId && l.spice === line.spice && (l.note ?? "") === (line.note ?? ""),
      );
      if (same) return ls.map((l) => (l === same ? { ...l, qty: Math.min(20, l.qty + line.qty) } : l));
      return [...ls, line];
    });
    setSelected(null);
    toast("success", "Added to cart", `${line.qty} × ${line.variantName ? `${line.name} (${line.variantName})` : line.name}`);
  };

  const place = async () => {
    setPlacing(true);
    try {
      const o = await placeOrder(table.id, cart);
      setCart(() => []);
      setSheet(null);
      setConfirmId(o.id);
    } catch (e) {
      toast("error", "Couldn't place order", e instanceof Error ? e.message : "Please try again.");
    } finally {
      setPlacing(false);
    }
  };

  const jump = (id: string) => {
    setActiveCat(id);
    const el = sectionRefs.current[id];
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 150, behavior: "smooth" });
  };

  return (
    <div className="mx-auto min-h-screen max-w-2xl bg-charcoal-50 pb-32">
      {/* ---------- Header ---------- */}
      <header className="arabesque relative overflow-hidden bg-emerald-900 px-4 pb-5 pt-4 text-white">
        <div className="flex items-start justify-between">
          <Logo light />
          <span className="rounded-full bg-gold-400 px-3 py-1 text-xs font-extrabold text-emerald-950 shadow">
            {table.kind === "majlis" ? "🕌 " : ""}
            {table.label}
          </span>
        </div>
        <p className="mt-3 text-sm text-white/80">Ahlan wa Sahlan! Order right from your table — we&apos;ll bring it to you.</p>
      </header>

      {/* ---------- Sticky utility + filters ---------- */}
      <div className="sticky top-0 z-30 border-b border-charcoal-100 bg-white/95 shadow-sm backdrop-blur">
        <div className="grid grid-cols-4 gap-1.5 px-3 pt-3">
          <UtilBtn icon={BellRing} label="Call Waiter" onClick={() => setSheet("waiter")} accent />
          <UtilBtn icon={Wifi} label="Free Wi-Fi" onClick={() => setSheet("wifi")} />
          <UtilBtn icon={ChefHat} label="My Orders" onClick={() => setSheet("orders")} badge={activeOrders.length || undefined} />
          <UtilBtn icon={Receipt} label="Bill / Pay" onClick={() => setSheet("bill")} />
        </div>
        <div className="flex items-center gap-2 px-3 pt-3">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal-400" />
            <input className="input py-2 pl-9 pr-8" placeholder="Search mandi, kunafa, shawarma…" value={query} onChange={(e) => setQuery(e.target.value)} />
            {query && (
              <button className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-charcoal-400" onClick={() => setQuery("")} aria-label="Clear search">
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <button
            onClick={() => setVegOnly((v) => !v)}
            className={cn("flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold ring-1 transition", vegOnly ? "bg-green-50 text-green-700 ring-green-600" : "bg-white text-charcoal-600 ring-charcoal-200")}
            aria-pressed={vegOnly}
          >
            <span className={cn("relative h-4 w-7 rounded-full transition", vegOnly ? "bg-green-600" : "bg-charcoal-200")}>
              <span className={cn("absolute top-0.5 h-3 w-3 rounded-full bg-white transition-all", vegOnly ? "left-3.5" : "left-0.5")} />
            </span>
            Veg only
          </button>
        </div>
        <nav className="no-scrollbar flex gap-2 overflow-x-auto px-3 py-2.5">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              onClick={() => jump(c.id)}
              className={cn(
                "shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition",
                activeCat === c.id ? "bg-emerald-800 text-white" : "bg-charcoal-100 text-charcoal-700",
              )}
            >
              {c.short}
            </button>
          ))}
        </nav>
      </div>

      {/* ---------- Active order banner ---------- */}
      {activeOrders.length > 0 && (
        <button onClick={() => setSheet("orders")} className="mx-3 mt-3 flex w-[calc(100%-1.5rem)] items-center gap-3 rounded-2xl bg-gold-50 p-3 text-left ring-1 ring-gold-300">
          <span className="flex h-10 w-10 shrink-0 animate-pulseRing items-center justify-center rounded-full bg-gold-400 text-emerald-950">
            <ChefHat className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold text-emerald-900">
              {activeOrders.length} order{activeOrders.length > 1 ? "s" : ""} in progress
            </span>
            <span className="block text-xs text-charcoal-600">Tap to track live status</span>
          </span>
          <span className="text-xs font-bold text-gold-700">Track →</span>
        </button>
      )}

      {/* ---------- Menu ---------- */}
      <main className="px-3">
        {CATEGORIES.map((c) => {
          const items = filtered.filter((m) => m.category === c.id);
          if (!items.length) return null;
          return (
            <section key={c.id} ref={(el) => { sectionRefs.current[c.id] = el; }} className="pt-5">
              <h2 className="mb-3 flex items-center gap-2 font-display text-xl font-bold text-emerald-900">
                <span className="h-5 w-1 rounded-full bg-gold-400" />
                {c.name}
                <span className="text-xs font-normal text-charcoal-400">({items.length})</span>
              </h2>
              <div className="space-y-3">
                {items.map((m) => (
                  <MenuCard key={m.id} item={m} inCart={qtyInCart(m.id)} onAdd={() => setSelected(m)} />
                ))}
              </div>
            </section>
          );
        })}
        {filtered.length === 0 && (
          <div className="py-16 text-center text-charcoal-400">
            <Search className="mx-auto mb-2 h-8 w-8" />
            No dishes match &ldquo;{query}&rdquo;{vegOnly ? " in Veg" : ""}.
          </div>
        )}

        <div className="mt-10 space-y-3 text-center">
          <button className="btn-ghost" onClick={() => setSheet("feedback")}>
            <Star className="h-4 w-4 text-gold-500" /> Rate Us
          </button>
          <p className="text-[11px] text-charcoal-400">
            Prices in ₹ · {settings.gstRate}% GST extra · {settings.address}
          </p>
        </div>
      </main>

      {/* ---------- Floating cart bar ---------- */}
      {cartCount > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-2xl p-3">
          <button onClick={() => setSheet("cart")} className="flex w-full items-center justify-between rounded-2xl bg-emerald-900 px-4 py-3.5 text-white shadow-2xl ring-1 ring-gold-400/40">
            <span className="flex items-center gap-3">
              <span className="relative">
                <ShoppingBag className="h-6 w-6 text-gold-300" />
                <span className="absolute -right-2 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-gold-400 px-1 text-[11px] font-extrabold text-emerald-950">
                  {cartCount}
                </span>
              </span>
              <span className="text-left">
                <span className="block text-sm font-bold">{formatINR(cartTotal)}</span>
                <span className="block text-[11px] text-white/60">incl. GST</span>
              </span>
            </span>
            <span className="flex items-center gap-1 font-bold text-gold-300">View Cart →</span>
          </button>
        </div>
      )}

      {/* ---------- Sheets ---------- */}
      <ItemSheet item={selected} onClose={() => setSelected(null)} onAdd={addLine} />
      <CartSheet
        open={sheet === "cart"}
        onClose={() => setSheet(null)}
        lines={cart}
        setLines={setCart}
        gstRate={settings.gstRate}
        onPlace={place}
        placing={placing}
        tableLabel={table.label}
        hasActiveSession={!!session && session.status === "active"}
      />
      <OrderConfirmation
        order={confirmOrder}
        onClose={() => setConfirmId(null)}
        onTrack={() => {
          setConfirmId(null);
          setSheet("orders");
        }}
      />
      <OrdersSheet open={sheet === "orders"} onClose={() => setSheet(null)} orders={orders} onBill={() => setSheet("bill")} />
      <BillSheet open={sheet === "bill"} onClose={() => setSheet(null)} session={session} orders={orders} settings={settings} onRate={() => setSheet("feedback")} />
      <WaiterSheet open={sheet === "waiter"} onClose={() => setSheet(null)} tableId={table.id} />
      <WifiSheet open={sheet === "wifi"} onClose={() => setSheet(null)} settings={settings} />
      <FeedbackSheet open={sheet === "feedback"} onClose={() => setSheet(null)} tableId={table.id} sessionId={session?.id} googleReviewUrl={settings.googleReviewUrl} />
    </div>
  );
}

function UtilBtn({
  icon: Icon,
  label,
  onClick,
  accent,
  badge,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  onClick: () => void;
  accent?: boolean;
  badge?: number;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "relative flex flex-col items-center gap-1 rounded-xl py-2 text-[11px] font-bold transition active:scale-95",
        accent ? "bg-gold-400 text-emerald-950" : "bg-emerald-50 text-emerald-900",
      )}
    >
      <Icon className="h-5 w-5" />
      {label}
      {badge ? (
        <span className="absolute right-1.5 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] text-white">{badge}</span>
      ) : null}
    </button>
  );
}

function MenuCard({ item, inCart, onAdd, browse = false }: { item: MenuItem; inCart: number; onAdd: () => void; browse?: boolean }) {
  const from = item.variants?.length ? Math.min(...item.variants.map((v) => v.price)) : item.price;
  return (
    <article className={cn("card flex gap-3 p-3.5", !item.inStock && "opacity-60")}>
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex items-center gap-2">
          <VegMark veg={item.isVeg} />
          {item.tags.slice(0, 2).map((t) => (
            <TagChip key={t} tag={t} />
          ))}
        </div>
        <h3 className="font-semibold leading-snug text-charcoal-900">{item.name}</h3>
        <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-charcoal-600">{item.description}</p>
        <div className="mt-2 flex items-center gap-3">
          <span className="font-bold text-emerald-900">
            {item.variants?.length ? <span className="text-xs font-medium text-charcoal-400">from </span> : null}
            {formatINR(from)}
          </span>
          <span className="flex items-center gap-1 text-[11px] text-charcoal-400">
            <Clock className="h-3 w-3" /> {item.prepTime} min
          </span>
        </div>
      </div>
      <div className="flex w-28 shrink-0 flex-col items-center justify-center gap-1.5">
        {item.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.image}
            alt={item.name}
            loading="lazy"
            decoding="async"
            className={cn("h-24 w-full rounded-xl object-cover ring-1 ring-black/5", !item.inStock && "grayscale")}
          />
        ) : (
          <div className="arabesque flex h-20 w-full items-center justify-center rounded-xl bg-gradient-to-br from-emerald-800 to-emerald-950 font-display text-2xl font-bold text-gold-300">
            {item.name.charAt(0)}
          </div>
        )}
        {browse ? (
          item.inStock ? null : <span className="-mt-4 rounded-lg bg-charcoal-700 px-2 py-1 text-[10px] font-bold uppercase text-white">Sold out</span>
        ) : item.inStock ? (
          <button onClick={onAdd} className="btn -mt-4 w-[88%] bg-white px-2 py-1.5 text-xs font-extrabold text-emerald-800 shadow-md ring-1 ring-emerald-700/30">
            {inCart > 0 ? `${inCart} in cart` : <><Plus className="h-3.5 w-3.5" /> ADD</>}
          </button>
        ) : (
          <span className="-mt-4 rounded-lg bg-charcoal-700 px-2 py-1 text-[10px] font-bold uppercase text-white">Sold out</span>
        )}
        {!browse && item.variants?.length && item.inStock ? <span className="text-[10px] text-charcoal-400">customisable</span> : null}
      </div>
    </article>
  );
}

function Loading() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-emerald-800 border-t-gold-400" />
    </div>
  );
}

/** /menu without ?table= — read-only menu for anyone browsing the website. */
function BrowseMenu({
  state,
  vegOnly,
  setVegOnly,
  query,
  setQuery,
  filtered,
}: {
  state: NonNullable<ReturnType<typeof useAppState>>;
  vegOnly: boolean;
  setVegOnly: (fn: (v: boolean) => boolean) => void;
  query: string;
  setQuery: (q: string) => void;
  filtered: MenuItem[];
}) {
  return (
    <div className="mx-auto min-h-screen max-w-2xl bg-charcoal-50 pb-16">
      <header className="arabesque bg-emerald-900 px-4 pb-5 pt-4 text-white">
        <div className="flex items-start justify-between">
          <a href="/" aria-label="Home">
            <Logo light />
          </a>
          <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-gold-300">Menu</span>
        </div>
        <div className="mt-4 rounded-2xl bg-white/10 p-3 text-sm">
          <p className="flex items-center gap-2 font-semibold">
            <QrCode className="h-4 w-4 text-gold-300" /> Dining in? Scan the QR code on your table to order.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <a href="/order" className="btn bg-gold-400 py-2.5 text-emerald-950">
              <ShoppingBag className="h-4 w-4" /> Order online
            </a>
            <a href="/order?tab=book" className="btn bg-white/10 py-2.5 text-white ring-1 ring-gold-400/40">
              Book a table
            </a>
          </div>
        </div>
      </header>
      <div className="sticky top-0 z-30 border-b border-charcoal-100 bg-white/95 px-3 py-3 shadow-sm backdrop-blur">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal-400" />
            <input className="input py-2 pl-9" placeholder="Search mandi, kunafa, shawarma…" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <button
            onClick={() => setVegOnly((v) => !v)}
            className={cn("rounded-xl px-3 text-xs font-bold ring-1", vegOnly ? "bg-green-50 text-green-700 ring-green-600" : "bg-white text-charcoal-600 ring-charcoal-200")}
            aria-pressed={vegOnly}
          >
            Veg only
          </button>
        </div>
      </div>
      <main className="px-3">
        {CATEGORIES.map((c) => {
          const items = filtered.filter((m) => m.category === c.id);
          if (!items.length) return null;
          return (
            <section key={c.id} className="pt-5">
              <h2 className="mb-3 flex items-center gap-2 font-display text-xl font-bold text-emerald-900">
                <span className="h-5 w-1 rounded-full bg-gold-400" /> {c.name}
              </h2>
              <div className="space-y-3">
                {items.map((m) => (
                  <MenuCard key={m.id} item={m} inCart={0} onAdd={() => undefined} browse />
                ))}
              </div>
            </section>
          );
        })}
        <p className="mt-8 text-center text-[11px] text-charcoal-400">
          Prices in ₹ · {state.settings.gstRate}% GST extra · {state.settings.address}
        </p>
      </main>
    </div>
  );
}
