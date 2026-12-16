"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Bike,
  CalendarDays,
  CheckCircle2,
  Clock,
  CreditCard,
  Hourglass,
  MapPin,
  MessageCircle,
  Minus,
  Package,
  Phone,
  Plus,
  Search,
  ShoppingBag,
  Smartphone,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { Logo } from "@/components/Logo";
import { Modal } from "@/components/ui/Modal";
import { QRImage } from "@/components/ui/QRImage";
import { useToast } from "@/components/ui/Toast";
import { ItemSheet } from "@/components/customer/ItemSheet";
import { ProgressTracker, TagChip, VegMark } from "@/components/customer/MenuBits";
import {
  bookingSlots,
  cancelOwnBooking,
  cancelOwnOnlineOrder,
  claimOnlinePayment,
  confirmOnlineOrderPayment,
  createBooking,
  onlineDeliveryFee,
  placeOnlineOrder,
} from "@/lib/actions";
import { CATEGORIES } from "@/lib/menu-data";
import { getAdapter, useAppState, useNow } from "@/lib/store";
import type { AppState, Booking, CartLine, MenuItem, Order, PaymentMode } from "@/lib/types";
import { buildUpiUri, cn, computeBill, dateKey, formatINR, formatTime, lineLabel, linesSubtotal, waLink } from "@/lib/utils";

const CART_KEY = "dubai-dhaba:online-cart";
const MINE_KEY = "dubai-dhaba:my-online";
const PROFILE_KEY = "dubai-dhaba:online-profile";

interface Mine {
  orders: { id: string; token: string }[];
  bookings: { id: string; token: string }[];
}

function loadJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function saveJSON(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {}
}

function niceTime(t: string): string {
  const [h, m] = t.split(":").map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });
}

export function OnlineOrderPage({ initialTab }: { initialTab: "order" | "book" }) {
  const state = useAppState();
  const [tab, setTab] = useState<"order" | "book" | "mine">(initialTab);
  const [mine, setMine] = useState<Mine>({ orders: [], bookings: [] });

  useEffect(() => setMine(loadJSON<Mine>(MINE_KEY, { orders: [], bookings: [] })), []);
  const remember = (kind: "orders" | "bookings", id: string, token: string) => {
    const m = loadJSON<Mine>(MINE_KEY, { orders: [], bookings: [] });
    const next = { ...m, [kind]: [{ id, token }, ...(m[kind] ?? []).filter((x) => x.id !== id)].slice(0, 20) };
    saveJSON(MINE_KEY, next);
    setMine(next);
    void getAdapter().refreshNow?.(); // load this order/booking (only visible with its private token)
  };

  if (!state) return <div className="flex min-h-screen items-center justify-center text-charcoal-400">Loading…</div>;
  const s = state.settings;
  const orderingOn = s.deliveryEnabled || s.takeawayEnabled;
  const myOrders = mine.orders.map((m) => state.orders.find((o) => o.id === m.id && o.trackToken === m.token)).filter(Boolean) as Order[];
  const myBookings = mine.bookings.map((m) => state.bookings.find((b) => b.id === m.id && b.trackToken === m.token)).filter(Boolean) as Booking[];
  const liveCount = myOrders.filter((o) => o.status !== "served" && o.status !== "cancelled").length + myBookings.filter((b) => b.status === "pending" || b.status === "confirmed").length;

  return (
    <div className="mx-auto min-h-screen max-w-2xl bg-charcoal-50 pb-32">
      <header className="arabesque bg-emerald-900 px-4 pb-5 pt-4 text-white">
        <div className="flex items-start justify-between gap-3">
          <Logo light />
          <a href={`tel:${s.phone.replace(/[^\d+]/g, "")}`} className="btn bg-white/10 px-3 py-2 text-xs text-white">
            <Phone className="h-4 w-4" /> Call
          </a>
        </div>
        <p className="mt-3 flex items-start gap-1.5 text-xs text-white/70">
          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {s.address}
        </p>
      </header>

      <div className="sticky top-0 z-30 grid grid-cols-3 gap-1.5 border-b border-charcoal-100 bg-white/95 p-2 shadow-sm backdrop-blur">
        {(
          [
            ["order", "Order Online", ShoppingBag],
            ["book", "Book a Table", CalendarDays],
            ["mine", "My Orders", Clock],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={cn("relative flex flex-col items-center gap-0.5 rounded-xl py-2 text-xs font-bold", tab === id ? "bg-emerald-800 text-white" : "bg-emerald-50 text-emerald-900")}
          >
            <Icon className="h-5 w-5" />
            {label}
            {id === "mine" && liveCount > 0 && (
              <span className="absolute right-2 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-gold-400 px-1 text-[10px] text-emerald-950">{liveCount}</span>
            )}
          </button>
        ))}
      </div>

      {tab === "order" &&
        (orderingOn ? (
          <OrderTab
            state={state}
            onPlaced={(o) => {
              remember("orders", o.id, o.trackToken!);
              setTab("mine");
            }}
          />
        ) : (
          <Closed text="Online ordering is paused right now. Please call us to order." />
        ))}
      {tab === "book" &&
        (s.bookingEnabled ? (
          <BookTab
            state={state}
            onBooked={(b) => {
              remember("bookings", b.id, b.trackToken);
              setTab("mine");
            }}
          />
        ) : (
          <Closed text="Online table booking is closed right now. Please call us to reserve." />
        ))}
      {tab === "mine" && <MineTab state={state} orders={myOrders} bookings={myBookings} />}
    </div>
  );
}

function Closed({ text }: { text: string }) {
  return <p className="m-4 rounded-2xl bg-white p-8 text-center text-sm text-charcoal-600 shadow-card">{text}</p>;
}

// ================================================================== Order tab

function OrderTab({ state, onPlaced }: { state: AppState; onPlaced: (o: Order) => void }) {
  const toast = useToast();
  const s = state.settings;
  const [channel, setChannel] = useState<"delivery" | "takeaway">(s.deliveryEnabled ? "delivery" : "takeaway");
  const [q, setQ] = useState("");
  const [vegOnly, setVegOnly] = useState(false);
  const [selected, setSelected] = useState<MenuItem | null>(null);
  const [cart, setCartState] = useState<CartLine[]>([]);
  const [checkout, setCheckout] = useState(false);

  useEffect(() => setCartState(loadJSON<CartLine[]>(CART_KEY, [])), []);
  const setCart = (fn: (c: CartLine[]) => CartLine[]) =>
    setCartState((prev) => {
      const next = fn(prev);
      saveJSON(CART_KEY, next);
      return next;
    });

  useEffect(() => {
    if (channel === "delivery" && !s.deliveryEnabled) setChannel("takeaway");
    if (channel === "takeaway" && !s.takeawayEnabled) setChannel("delivery");
  }, [s.deliveryEnabled, s.takeawayEnabled, channel]);

  const items = useMemo(
    () => state.menu.filter((m) => (!vegOnly || m.isVeg) && (!q || m.name.toLowerCase().includes(q.toLowerCase()) || m.description.toLowerCase().includes(q.toLowerCase()))),
    [state.menu, vegOnly, q],
  );
  const count = cart.reduce((a, l) => a + l.qty, 0);
  const sub = linesSubtotal(cart);
  const total = computeBill(sub, s.gstRate).total + onlineDeliveryFee(s, channel, sub);

  const add = (line: CartLine) => {
    setCart((ls) => {
      const same = ls.find((l) => l.itemId === line.itemId && l.variantId === line.variantId && l.spice === line.spice && (l.note ?? "") === (line.note ?? ""));
      return same ? ls.map((l) => (l === same ? { ...l, qty: Math.min(20, l.qty + line.qty) } : l)) : [...ls, line];
    });
    setSelected(null);
    toast("success", "Added to cart", lineLabel(line));
  };

  return (
    <div>
      <div className="space-y-3 p-3">
        <div className="grid grid-cols-2 gap-2">
          {s.deliveryEnabled && (
            <button onClick={() => setChannel("delivery")} className={cn("flex items-center gap-2 rounded-2xl p-3 text-left ring-2", channel === "delivery" ? "bg-emerald-900 text-white ring-emerald-900" : "bg-white ring-charcoal-200")}>
              <Bike className={cn("h-7 w-7", channel === "delivery" ? "text-gold-300" : "text-emerald-800")} />
              <span>
                <span className="block font-bold">Delivery</span>
                <span className={cn("block text-[11px]", channel === "delivery" ? "text-white/70" : "text-charcoal-400")}>
                  {s.freeDeliveryAbove ? `Free above ${formatINR(s.freeDeliveryAbove)}` : `${formatINR(s.deliveryFee)} delivery`}
                </span>
              </span>
            </button>
          )}
          {s.takeawayEnabled && (
            <button onClick={() => setChannel("takeaway")} className={cn("flex items-center gap-2 rounded-2xl p-3 text-left ring-2", channel === "takeaway" ? "bg-emerald-900 text-white ring-emerald-900" : "bg-white ring-charcoal-200")}>
              <Package className={cn("h-7 w-7", channel === "takeaway" ? "text-gold-300" : "text-emerald-800")} />
              <span>
                <span className="block font-bold">Takeaway</span>
                <span className={cn("block text-[11px]", channel === "takeaway" ? "text-white/70" : "text-charcoal-400")}>Pick up from the restaurant</span>
              </span>
            </button>
          )}
        </div>
        {channel === "delivery" && <p className="rounded-xl bg-gold-50 p-2.5 text-xs text-gold-700">🛵 {s.deliveryAreaNote} Minimum order {formatINR(s.minDeliveryOrder)}.</p>}
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal-400" />
            <input className="input pl-9" placeholder="Search dishes…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <button onClick={() => setVegOnly((v) => !v)} className={cn("rounded-xl px-3 text-xs font-bold ring-1", vegOnly ? "bg-green-50 text-green-700 ring-green-600" : "bg-white text-charcoal-600 ring-charcoal-200")}>
            Veg only
          </button>
        </div>
      </div>

      <div className="px-3">
        {CATEGORIES.map((c) => {
          const list = items.filter((m) => m.category === c.id);
          if (!list.length) return null;
          return (
            <section key={c.id} className="pt-4">
              <h2 className="mb-2 flex items-center gap-2 font-display text-lg font-bold text-emerald-900">
                <span className="h-5 w-1 rounded-full bg-gold-400" /> {c.name}
              </h2>
              <div className="space-y-2.5">
                {list.map((m) => {
                  const from = m.variants?.length ? Math.min(...m.variants.map((v) => v.price)) : m.price;
                  const inCart = cart.filter((l) => l.itemId === m.id).reduce((a, l) => a + l.qty, 0);
                  return (
                    <article key={m.id} className={cn("card flex gap-3 p-3", !m.inStock && "opacity-60")}>
                      <div className="min-w-0 flex-1">
                        <div className="mb-1 flex items-center gap-1.5">
                          <VegMark veg={m.isVeg} />
                          {m.tags.slice(0, 2).map((t) => (
                            <TagChip key={t} tag={t} />
                          ))}
                        </div>
                        <h3 className="font-semibold leading-snug">{m.name}</h3>
                        <p className="line-clamp-2 text-xs text-charcoal-600">{m.description}</p>
                        <p className="mt-1 font-bold text-emerald-900">
                          {m.variants?.length ? <span className="text-xs font-medium text-charcoal-400">from </span> : null}
                          {formatINR(from)}
                        </p>
                      </div>
                      <div className="flex w-24 shrink-0 flex-col items-center justify-center gap-1">
                        {m.image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={m.image} alt={m.name} loading="lazy" className="h-20 w-full rounded-xl object-cover" />
                        ) : (
                          <div className="arabesque flex h-16 w-full items-center justify-center rounded-xl bg-gradient-to-br from-emerald-800 to-emerald-950 font-display text-xl font-bold text-gold-300">
                            {m.name.charAt(0)}
                          </div>
                        )}
                        {m.inStock ? (
                          <button onClick={() => setSelected(m)} className="btn -mt-4 w-[90%] bg-white px-2 py-1.5 text-xs font-extrabold text-emerald-800 shadow-md ring-1 ring-emerald-700/30">
                            {inCart ? `${inCart} added` : <><Plus className="h-3.5 w-3.5" /> ADD</>}
                          </button>
                        ) : (
                          <span className="-mt-4 rounded-lg bg-charcoal-700 px-2 py-1 text-[10px] font-bold uppercase text-white">Sold out</span>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      {count > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-2xl p-3">
          <button onClick={() => setCheckout(true)} className="flex w-full items-center justify-between rounded-2xl bg-emerald-900 px-4 py-3.5 text-white shadow-2xl ring-1 ring-gold-400/40">
            <span className="flex items-center gap-3">
              <ShoppingBag className="h-6 w-6 text-gold-300" />
              <span className="text-left">
                <span className="block text-sm font-bold">
                  {count} item{count > 1 ? "s" : ""} · {formatINR(total)}
                </span>
                <span className="block text-[11px] text-white/60">{channel === "delivery" ? "Delivery" : "Takeaway"} · incl. GST</span>
              </span>
            </span>
            <span className="font-bold text-gold-300">Checkout →</span>
          </button>
        </div>
      )}

      <ItemSheet item={selected} onClose={() => setSelected(null)} onAdd={add} />
      {checkout && (
        <Checkout
          state={state}
          channel={channel}
          cart={cart}
          setCart={setCart}
          onClose={() => setCheckout(false)}
          onPlaced={(o) => {
            setCart(() => []);
            setCheckout(false);
            onPlaced(o);
          }}
        />
      )}
    </div>
  );
}

function Checkout({
  state,
  channel,
  cart,
  setCart,
  onClose,
  onPlaced,
}: {
  state: AppState;
  channel: "delivery" | "takeaway";
  cart: CartLine[];
  setCart: (fn: (c: CartLine[]) => CartLine[]) => void;
  onClose: () => void;
  onPlaced: (o: Order) => void;
}) {
  const toast = useToast();
  const s = state.settings;
  const [profile, setProfile] = useState({ name: "", phone: "", address: "", landmark: "" });
  const [note, setNote] = useState("");
  const [payment, setPayment] = useState<PaymentMode>("online");
  const [busy, setBusy] = useState(false);

  useEffect(() => setProfile(loadJSON(PROFILE_KEY, { name: "", phone: "", address: "", landmark: "" })), []);

  const sub = linesSubtotal(cart);
  const bill = computeBill(sub, s.gstRate);
  const fee = onlineDeliveryFee(s, channel, sub);
  const total = bill.total + fee;
  const belowMin = channel === "delivery" && sub < s.minDeliveryOrder;

  const change = (id: string, d: number) => setCart((ls) => ls.map((l) => (l.lineId === id ? { ...l, qty: Math.max(0, Math.min(20, l.qty + d)) } : l)).filter((l) => l.qty > 0));

  const place = async () => {
    setBusy(true);
    try {
      saveJSON(PROFILE_KEY, profile);
      const o = await placeOnlineOrder({ channel, customer: { ...profile, note }, lines: cart, payment });
      toast("success", `Order ${o.id} placed!`, payment === "online" ? "Complete the UPI payment on the next screen." : "We've started on your order.");
      onPlaced(o);
    } catch (e) {
      toast("error", "Couldn't place order", e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const payOptions: { id: PaymentMode; label: string; hint: string }[] = [
    { id: "online", label: "Pay now by UPI", hint: "GPay, PhonePe, Paytm" },
    channel === "delivery" ? { id: "cash", label: "Cash on delivery", hint: "Pay the delivery person" } : { id: "counter", label: "Pay at pickup", hint: "Cash or UPI at the counter" },
  ];

  return (
    <Modal
      open
      onClose={onClose}
      title={channel === "delivery" ? "Delivery checkout" : "Takeaway checkout"}
      footer={
        <div className="space-y-2">
          {belowMin && <p className="text-center text-xs font-semibold text-red-600">Add {formatINR(s.minDeliveryOrder - sub)} more for delivery.</p>}
          <button className="btn-primary w-full py-3.5 text-base" onClick={place} disabled={busy || belowMin || cart.length === 0}>
            {busy ? "Placing order…" : `Place order · ${formatINR(total)}`}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <ul className="divide-y divide-charcoal-100">
          {cart.map((l) => (
            <li key={l.lineId} className="flex items-center gap-2 py-2">
              <VegMark veg={l.isVeg} />
              <span className="min-w-0 flex-1 text-sm font-medium">{lineLabel(l)}</span>
              <div className="flex items-center rounded-lg bg-emerald-50 ring-1 ring-emerald-700/30">
                <button className="p-1.5 text-emerald-800" onClick={() => change(l.lineId, -1)} aria-label="Decrease">
                  {l.qty === 1 ? <Trash2 className="h-3.5 w-3.5" /> : <Minus className="h-3.5 w-3.5" />}
                </button>
                <span className="w-5 text-center text-sm font-bold">{l.qty}</span>
                <button className="p-1.5 text-emerald-800" onClick={() => change(l.lineId, 1)} aria-label="Increase">
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
              <span className="w-16 text-right text-sm font-semibold">{formatINR(l.qty * l.unitPrice)}</span>
            </li>
          ))}
        </ul>

        <div className="grid gap-2">
          <p className="label">Your details</p>
          <input className="input" placeholder="Full name" autoComplete="name" value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} />
          <input className="input" placeholder="10-digit mobile number" inputMode="numeric" autoComplete="tel" maxLength={14} value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} />
          {channel === "delivery" && (
            <>
              <textarea
                className="input min-h-[70px]"
                placeholder="Full address — flat/house no., building, street, area"
                autoComplete="street-address"
                value={profile.address}
                onChange={(e) => setProfile({ ...profile, address: e.target.value })}
              />
              <input className="input" placeholder="Landmark (optional)" value={profile.landmark} onChange={(e) => setProfile({ ...profile, landmark: e.target.value })} />
            </>
          )}
          <input className="input" placeholder="Note for the restaurant (optional)" maxLength={160} value={note} onChange={(e) => setNote(e.target.value)} />
        </div>

        <div>
          <p className="label">Payment</p>
          <div className="grid grid-cols-2 gap-2">
            {payOptions.map((p) => (
              <button key={p.id} onClick={() => setPayment(p.id)} className={cn("rounded-xl p-3 text-left ring-2", payment === p.id ? "bg-emerald-50 ring-emerald-700" : "bg-white ring-charcoal-200")}>
                <span className="block text-sm font-bold">{p.label}</span>
                <span className="block text-[11px] text-charcoal-400">{p.hint}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1 rounded-xl bg-charcoal-50 p-3 text-sm">
          <Row k="Item total" v={formatINR(bill.subtotal)} />
          <Row k={`GST (${s.gstRate}%)`} v={formatINR(bill.gst)} />
          {channel === "delivery" && <Row k="Delivery" v={fee ? formatINR(fee) : "FREE"} />}
          <div className="flex justify-between border-t border-charcoal-200 pt-1 text-base font-extrabold text-emerald-900">
            <span>To pay</span>
            <span>{formatINR(total)}</span>
          </div>
        </div>
      </div>
    </Modal>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between text-charcoal-600">
      <span>{k}</span>
      <span>{v}</span>
    </div>
  );
}

// ================================================================== Booking tab

const OCCASIONS = ["", "Birthday", "Anniversary", "Family get-together", "Business meal", "Date night", "Other"];

function BookTab({ state, onBooked }: { state: AppState; onBooked: (b: Booking) => void }) {
  const toast = useToast();
  const s = state.settings;
  const now = useNow(60000);
  const [date, setDate] = useState(dateKey());
  const [time, setTime] = useState("");
  const [guests, setGuests] = useState(2);
  const [seating, setSeating] = useState<Booking["seating"]>("any");
  const [occasion, setOccasion] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const p = loadJSON(PROFILE_KEY, { name: "", phone: "" });
    setName(p.name);
    setPhone(p.phone);
  }, []);

  const slots = bookingSlots(s).filter((t) => new Date(`${date}T${t}:00`).getTime() >= now + 30 * 60000);
  useEffect(() => {
    if (time && !slots.includes(time)) setTime("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, slots.join(",")]);
  const maxDate = dateKey(Date.now() + s.bookingAdvanceDays * 86400000);

  const book = async () => {
    if (!time) return toast("info", "Please pick a time");
    setBusy(true);
    try {
      const prev = loadJSON(PROFILE_KEY, { name: "", phone: "", address: "", landmark: "" });
      saveJSON(PROFILE_KEY, { ...prev, name, phone });
      const b = await createBooking({ name, phone, date, time, guests, seating, occasion, note });
      toast("success", `Booking ${b.id} received!`, "We'll confirm it shortly.");
      onBooked(b);
    } catch (e) {
      toast("error", "Couldn't book", e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4 p-3">
      <div className="card space-y-4 p-4">
        <h2 className="font-display text-xl font-bold text-emerald-900">Reserve your table</h2>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Date</label>
            <input className="input" type="date" value={date} min={dateKey()} max={maxDate} onChange={(e) => setDate(e.target.value || dateKey())} />
          </div>
          <div>
            <label className="label">Guests</label>
            <div className="flex items-center rounded-xl ring-1 ring-charcoal-200">
              <button className="p-3" onClick={() => setGuests((g) => Math.max(1, g - 1))} aria-label="Fewer guests">
                <Minus className="h-4 w-4" />
              </button>
              <span className="flex flex-1 items-center justify-center gap-1 font-bold">
                <Users className="h-4 w-4 text-charcoal-400" /> {guests}
              </span>
              <button className="p-3" onClick={() => setGuests((g) => Math.min(s.bookingMaxGuests, g + 1))} aria-label="More guests">
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
        <div>
          <label className="label">Time</label>
          {slots.length === 0 ? (
            <p className="rounded-xl bg-charcoal-50 p-3 text-sm text-charcoal-600">No more slots on this day — please pick another date.</p>
          ) : slots.length > 16 ? (
            <select className="input text-base" value={time} onChange={(e) => setTime(e.target.value)} aria-label="Booking time">
              <option value="">Choose a time…</option>
              {slots.map((t) => (
                <option key={t} value={t}>
                  {niceTime(t)}
                </option>
              ))}
            </select>
          ) : (
            <div className="grid grid-cols-4 gap-2">
              {slots.map((t) => (
                <button key={t} onClick={() => setTime(t)} className={cn("rounded-xl py-2 text-xs font-bold ring-1", time === t ? "bg-emerald-800 text-white ring-emerald-800" : "bg-white ring-charcoal-200")}>
                  {niceTime(t)}
                </button>
              ))}
            </div>
          )}
        </div>
        <div>
          <label className="label">Seating preference</label>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ["any", "No preference"],
                ["table", "Table"],
                ["majlis", "🕌 Majlis"],
              ] as const
            ).map(([id, label]) => (
              <button key={id} onClick={() => setSeating(id)} className={cn("rounded-xl py-2.5 text-xs font-bold ring-1", seating === id ? "bg-gold-400 text-emerald-950 ring-gold-500" : "bg-white ring-charcoal-200")}>
                {label}
              </button>
            ))}
          </div>
          {seating === "majlis" && <p className="mt-1 text-[11px] text-charcoal-400">Traditional floor seating for 6–8 guests — perfect for the Sultan Thaal.</p>}
          {seating === "table" && <p className="mt-1 text-[11px] text-charcoal-400">Each table seats 4 guests. For bigger groups we can join tables or suggest a Majlis.</p>}
        </div>
        <div className="grid gap-2">
          <input className="input" placeholder="Your name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
          <input className="input" placeholder="10-digit mobile number" inputMode="numeric" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <select className="input" value={occasion} onChange={(e) => setOccasion(e.target.value)}>
            {OCCASIONS.map((o) => (
              <option key={o} value={o}>
                {o || "Occasion (optional)"}
              </option>
            ))}
          </select>
          <input className="input" placeholder="Special request (optional) — e.g. high chair, cake" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
        <button className="btn-gold w-full py-3.5 text-base" onClick={book} disabled={busy || !time}>
          <CalendarDays className="h-5 w-5" /> {busy ? "Booking…" : time ? `Book for ${guests} · ${niceTime(time)}` : "Choose a time"}
        </button>
        <p className="text-center text-[11px] text-charcoal-400">Your table is held for 15 minutes after the booking time.</p>
      </div>
    </div>
  );
}

// ================================================================== My orders & bookings

function MineTab({ state, orders, bookings }: { state: AppState; orders: Order[]; bookings: Booking[] }) {
  if (!orders.length && !bookings.length) {
    return <Closed text="Your online orders and table bookings will appear here." />;
  }
  return (
    <div className="space-y-3 p-3">
      {orders.map((o) => (
        <OrderStatusCard key={o.id} order={o} state={state} />
      ))}
      {bookings.map((b) => (
        <BookingStatusCard key={b.id} b={b} state={state} />
      ))}
    </div>
  );
}

function OrderStatusCard({ order: o, state }: { order: Order; state: AppState }) {
  const toast = useToast();
  const now = useNow(15000);
  const [utr, setUtr] = useState("");
  const s = state.settings;
  const ses = state.sessions.find((x) => x.id === o.sessionId);
  const bill = computeBill(linesSubtotal(o.lines), s.gstRate);
  const total = bill.total + (o.deliveryFee ?? 0);
  const paid = ses?.paymentStatus === "paid";
  const remaining = Math.ceil((o.createdAt + o.etaMinutes * 60000 - now) / 60000);
  const upi = buildUpiUri({ upiId: s.upiId, payee: s.upiPayeeName, amount: total, note: `Dubai Dhaba ${o.id}`, ref: o.id });

  const payRazorpay = async () => {
    const w = window as unknown as { Razorpay?: new (o: Record<string, unknown>) => { open: () => void } };
    if (!w.Razorpay) {
      await new Promise<void>((res) => {
        const sc = document.createElement("script");
        sc.src = "https://checkout.razorpay.com/v1/checkout.js";
        sc.onload = () => res();
        sc.onerror = () => res();
        document.body.appendChild(sc);
      });
    }
    if (!w.Razorpay) return toast("error", "Card payment unavailable", "Please use UPI.");
    new w.Razorpay({
      key: s.razorpayKeyId,
      amount: Math.round(total * 100),
      currency: "INR",
      name: s.restaurantName,
      description: `Order ${o.id}`,
      prefill: { name: o.customer?.name, contact: o.customer?.phone },
      theme: { color: "#073B2C" },
      handler: async (r: { razorpay_payment_id: string }) => {
        await confirmOnlineOrderPayment(o.id, o.trackToken!, total, r.razorpay_payment_id);
        toast("success", "Payment successful");
      },
    }).open();
  };

  return (
    <article className="card space-y-3 p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="flex items-center gap-1.5 text-sm font-bold text-emerald-900">
            {o.channel === "delivery" ? <Bike className="h-4 w-4" /> : <Package className="h-4 w-4" />}
            {o.channel === "delivery" ? "Delivery" : "Takeaway"} · <span className="font-mono">{o.id}</span>
          </p>
          <p className="text-xs text-charcoal-400">
            {new Date(o.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} {formatTime(o.createdAt)} · {formatINR(total)}
          </p>
        </div>
        {o.status !== "served" && o.status !== "cancelled" && (
          <span className="chip bg-gold-100 text-gold-700">
            <Clock className="h-3 w-3" /> {o.status === "ready" ? (o.channel === "delivery" ? "On the way" : "Ready!") : remaining > 0 ? `~${remaining} min` : "Almost ready"}
          </span>
        )}
      </div>
      <ProgressTracker status={o.status} channel={o.channel} />
      {o.cancelReason && <p className="text-xs font-semibold text-red-700">{o.cancelReason}. Any online payment will be refunded.</p>}
      <p className="text-xs text-charcoal-600">{o.lines.map((l) => `${l.qty}× ${lineLabel(l)}`).join(", ")}</p>

      {o.status !== "cancelled" &&
        (paid ? (
          <p className="flex items-center gap-2 rounded-xl bg-emerald-50 p-2.5 text-sm font-semibold text-emerald-800">
            <CheckCircle2 className="h-4 w-4" /> Paid {formatINR(ses?.amountPaid ?? total)}
          </p>
        ) : ses?.paymentMode === "online" ? (
          ses.paymentClaimedAt ? (
            <p className="flex items-center gap-2 rounded-xl bg-gold-50 p-2.5 text-sm text-gold-700">
              <Hourglass className="h-4 w-4" /> Payment being verified by the restaurant…
            </p>
          ) : (
            <div className="space-y-2 rounded-2xl bg-charcoal-50 p-3 text-center">
              <p className="text-sm font-bold">Pay {formatINR(total)} by UPI</p>
              <div className="mx-auto w-fit rounded-2xl bg-white p-2 ring-2 ring-gold-400">
                <QRImage value={upi} size={170} alt="UPI QR" />
              </div>
              <a href={upi} className="btn-primary w-full sm:hidden">
                <Smartphone className="h-4 w-4" /> Open UPI app
              </a>
              {s.razorpayKeyId && (
                <button className="btn-ghost w-full" onClick={payRazorpay}>
                  <CreditCard className="h-4 w-4" /> Card / Netbanking
                </button>
              )}
              <input className="input" placeholder="UPI reference / UTR (optional)" value={utr} onChange={(e) => setUtr(e.target.value.replace(/[^0-9A-Za-z]/g, "").slice(0, 22))} />
              <button
                className="btn-gold w-full"
                onClick={async () => {
                  await claimOnlinePayment(o.id, o.trackToken!, utr);
                  toast("success", "Thanks! We're verifying your payment.");
                }}
              >
                I have paid
              </button>
            </div>
          )
        ) : (
          <p className="rounded-xl bg-charcoal-50 p-2.5 text-sm text-charcoal-600">
            {ses?.paymentMode === "cash" ? `Pay ${formatINR(total)} in cash on delivery.` : `Pay ${formatINR(total)} at the counter when you pick up.`}
          </p>
        ))}

      <div className="flex flex-wrap gap-2">
        <a className="btn-ghost flex-1 py-2 text-xs" href={`tel:${s.phone.replace(/[^\d+]/g, "")}`}>
          <Phone className="h-3.5 w-3.5" /> Call restaurant
        </a>
        {o.status === "received" && (
          <button
            className="btn-ghost flex-1 py-2 text-xs text-red-700"
            onClick={async () => {
              if (!window.confirm(`Cancel order ${o.id}?`)) return;
              try {
                await cancelOwnOnlineOrder(o.id, o.trackToken!);
                toast("success", "Order cancelled");
              } catch (e) {
                toast("error", "Couldn't cancel", e instanceof Error ? e.message : undefined);
              }
            }}
          >
            <X className="h-3.5 w-3.5" /> Cancel order
          </button>
        )}
      </div>
    </article>
  );
}

const B_STATUS: Record<Booking["status"], { label: string; cls: string; text: string }> = {
  pending: { label: "Waiting for confirmation", cls: "bg-gold-100 text-gold-700", text: "We've received your request and will confirm shortly." },
  confirmed: { label: "Confirmed ✓", cls: "bg-emerald-700 text-white", text: "Your table is reserved. See you soon!" },
  seated: { label: "Seated", cls: "bg-sky-600 text-white", text: "Enjoy your meal!" },
  completed: { label: "Completed", cls: "bg-charcoal-200 text-charcoal-700", text: "Thank you for dining with us." },
  cancelled: { label: "Cancelled", cls: "bg-red-100 text-red-700", text: "This booking was cancelled." },
  "no-show": { label: "Missed", cls: "bg-red-100 text-red-700", text: "We missed you this time." },
};

function BookingStatusCard({ b, state }: { b: Booking; state: AppState }) {
  const toast = useToast();
  const st = B_STATUS[b.status];
  const dateLabel = new Date(`${b.date}T00:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
  const msg = `Hello ${state.settings.restaurantName}, I booked a table.\nBooking ID: ${b.id}\nName: ${b.name}\nDate: ${dateLabel}, ${niceTime(b.time)}\nGuests: ${b.guests}`;
  return (
    <article className="card space-y-2 p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="flex items-center gap-1.5 text-sm font-bold text-emerald-900">
            <CalendarDays className="h-4 w-4" /> Table booking · <span className="font-mono">{b.id}</span>
          </p>
          <p className="text-sm">
            {dateLabel}, <b>{niceTime(b.time)}</b> · {b.guests} guests{b.seating === "majlis" ? " · Majlis" : ""}
          </p>
        </div>
        <span className={cn("chip", st.cls)}>{st.label}</span>
      </div>
      <p className="text-xs text-charcoal-600">
        {st.text}
        {b.tableId && b.status === "confirmed" ? ` Your table: ${b.tableId}.` : ""}
      </p>
      <div className="flex flex-wrap gap-2">
        <a className="btn flex-1 bg-[#25D366] py-2 text-xs text-white" href={waLink(state.settings.ownerWhatsapp, msg)} target="_blank" rel="noopener noreferrer">
          <MessageCircle className="h-3.5 w-3.5" /> WhatsApp us
        </a>
        {(b.status === "pending" || b.status === "confirmed") && (
          <button
            className="btn-ghost flex-1 py-2 text-xs text-red-700"
            onClick={async () => {
              if (!window.confirm(`Cancel booking ${b.id}?`)) return;
              try {
                await cancelOwnBooking(b.id, b.trackToken);
                toast("success", "Booking cancelled");
              } catch (e) {
                toast("error", "Couldn't cancel", e instanceof Error ? e.message : undefined);
              }
            }}
          >
            <X className="h-3.5 w-3.5" /> Cancel booking
          </button>
        )}
      </div>
    </article>
  );
}
