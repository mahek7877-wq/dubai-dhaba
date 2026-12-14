"use client";

import { useState } from "react";
import { CalendarCheck, CalendarDays, Check, MessageCircle, Phone, Plus, Users, X } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { bookingSlots, createBooking, updateBooking } from "@/lib/actions";
import { seatsLabel, TABLES } from "@/lib/config";
import type { AppState, Booking, BookingStatus } from "@/lib/types";
import { cn, dateKey, phoneLink, waLink } from "@/lib/utils";

const STATUS: Record<BookingStatus, { label: string; cls: string }> = {
  pending: { label: "New — confirm", cls: "bg-gold-400 text-emerald-950" },
  confirmed: { label: "Confirmed", cls: "bg-emerald-700 text-white" },
  seated: { label: "Seated", cls: "bg-sky-600 text-white" },
  completed: { label: "Completed", cls: "bg-charcoal-200 text-charcoal-700" },
  cancelled: { label: "Cancelled", cls: "bg-red-100 text-red-700" },
  "no-show": { label: "No-show", cls: "bg-red-600 text-white" },
};

function niceDate(d: string): string {
  const t = dateKey();
  const tomorrow = dateKey(Date.now() + 86400000);
  if (d === t) return "Today";
  if (d === tomorrow) return "Tomorrow";
  return new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
}

function niceTime(t: string): string {
  const [h, m] = t.split(":").map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });
}

export function Bookings({ state, canEdit }: { state: AppState; canEdit: boolean }) {
  const [view, setView] = useState<"today" | "upcoming" | "pending" | "past">("today");
  const [adding, setAdding] = useState(false);
  const today = dateKey();
  const all = [...state.bookings].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const pending = all.filter((b) => b.status === "pending" && b.date >= today);
  const list =
    view === "today"
      ? all.filter((b) => b.date === today)
      : view === "upcoming"
        ? all.filter((b) => b.date > today && !["cancelled"].includes(b.status))
        : view === "pending"
          ? pending
          : all.filter((b) => b.date < today).reverse().slice(0, 100);
  const todayGuests = all.filter((b) => b.date === today && ["pending", "confirmed", "seated"].includes(b.status)).reduce((s, b) => s + b.guests, 0);

  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap items-center gap-3 p-3">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold text-emerald-900">
          <CalendarDays className="h-5 w-5 text-gold-500" /> Table bookings
        </h2>
        <span className="chip bg-emerald-50 text-emerald-800">
          <Users className="h-3 w-3" /> {todayGuests} guests expected today
        </span>
        {canEdit && (
          <button className="btn-primary ml-auto py-2" onClick={() => setAdding(true)}>
            <Plus className="h-4 w-4" /> Add phone booking
          </button>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {(
          [
            ["today", "Today"],
            ["pending", `Needs confirmation (${pending.length})`],
            ["upcoming", "Upcoming"],
            ["past", "Past"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setView(id)}
            className={cn("btn py-2", view === id ? "bg-emerald-800 text-white" : "bg-white text-charcoal-700 ring-1 ring-charcoal-200", id === "pending" && pending.length > 0 && view !== id && "ring-2 ring-gold-400")}
          >
            {label}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <p className="card py-12 text-center text-sm text-charcoal-400">No bookings here.</p>
      ) : (
        <div className="space-y-2">
          {list.map((b) => (
            <BookingRow key={b.id} b={b} state={state} canEdit={canEdit} />
          ))}
        </div>
      )}
      {adding && <AddBooking state={state} onClose={() => setAdding(false)} />}
    </div>
  );
}

function BookingRow({ b, state, canEdit }: { b: Booking; state: AppState; canEdit: boolean }) {
  const toast = useToast();
  const set = async (patch: Partial<Pick<Booking, "status" | "tableId">>, msg: string) => {
    await updateBooking(b.id, patch);
    toast("success", msg, `${b.id} · ${b.name}`);
  };
  const confirmMsg = `Hello ${b.name}, your table at ${state.settings.restaurantName} is confirmed ✅\n📅 ${niceDate(b.date)}, ${niceTime(b.time)}\n👥 ${b.guests} guests${
    b.tableId ? `\n🪑 ${TABLES.find((t) => t.id === b.tableId)?.label ?? b.tableId}` : ""
  }\nBooking ID: ${b.id}\n📍 ${state.settings.address}\nSee you soon!`;
  const options = TABLES.filter((t) => b.seating === "any" || t.kind === b.seating);

  return (
    <div className={cn("card flex flex-wrap items-center gap-3 p-3", b.status === "pending" && "ring-2 ring-gold-400")}>
      <div className="w-28 text-center">
        <p className="font-display text-xl font-extrabold text-emerald-900">{niceTime(b.time)}</p>
        <p className="text-[11px] font-semibold text-charcoal-600">{niceDate(b.date)}</p>
      </div>
      <div className="min-w-[180px] flex-1">
        <p className="font-bold">
          {b.name} <span className="font-mono text-xs font-normal text-charcoal-400">{b.id}</span>
        </p>
        <p className="text-xs text-charcoal-600">
          👥 {b.guests} · {b.seating === "majlis" ? "🕌 Majlis" : b.seating === "table" ? "Table" : "Any seating"}
          {b.occasion ? ` · 🎉 ${b.occasion}` : ""}
        </p>
        {b.note && <p className="text-xs text-gold-700">📝 {b.note}</p>}
      </div>
      <span className={cn("chip", STATUS[b.status].cls)}>{STATUS[b.status].label}</span>
      <div className="flex flex-wrap items-center gap-1.5">
        <a href={phoneLink(b.phone)} className="btn bg-white px-2.5 py-1.5 text-xs ring-1 ring-charcoal-200" title={b.phone}>
          <Phone className="h-3.5 w-3.5" />
        </a>
        <a href={waLink(`91${b.phone}`, confirmMsg)} target="_blank" rel="noopener noreferrer" className="btn bg-[#25D366] px-2.5 py-1.5 text-xs text-white" title="Send confirmation on WhatsApp">
          <MessageCircle className="h-3.5 w-3.5" />
        </a>
        {canEdit && ["pending", "confirmed"].includes(b.status) && (
          <select className="input w-auto py-1.5 text-xs" value={b.tableId ?? ""} onChange={(e) => set({ tableId: e.target.value || undefined }, "Table assigned")}>
            <option value="">Assign table…</option>
            {options.map((t) => (
              <option key={t.id} value={t.id}>
                {t.id} ({seatsLabel(t)})
              </option>
            ))}
          </select>
        )}
        {canEdit && b.status === "pending" && (
          <button className="btn-primary px-3 py-1.5 text-xs" onClick={() => set({ status: "confirmed" }, "Booking confirmed")}>
            <Check className="h-3.5 w-3.5" /> Confirm
          </button>
        )}
        {canEdit && b.status === "confirmed" && (
          <button className="btn-gold px-3 py-1.5 text-xs" onClick={() => set({ status: "seated" }, "Guests seated")}>
            <CalendarCheck className="h-3.5 w-3.5" /> Seated
          </button>
        )}
        {canEdit && b.status === "seated" && (
          <button className="btn-ghost px-3 py-1.5 text-xs" onClick={() => set({ status: "completed" }, "Booking completed")}>
            Done
          </button>
        )}
        {canEdit && b.status === "confirmed" && (
          <button className="btn-ghost px-3 py-1.5 text-xs" onClick={() => set({ status: "no-show" }, "Marked no-show")}>
            No-show
          </button>
        )}
        {canEdit && ["pending", "confirmed"].includes(b.status) && (
          <button
            className="rounded-lg p-1.5 text-charcoal-400 hover:bg-red-50 hover:text-red-600"
            title="Cancel booking"
            onClick={() => window.confirm(`Cancel booking ${b.id} for ${b.name}?`) && set({ status: "cancelled" }, "Booking cancelled")}
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}

function AddBooking({ state, onClose }: { state: AppState; onClose: () => void }) {
  const toast = useToast();
  const slots = bookingSlots(state.settings);
  const [f, setF] = useState({ name: "", phone: "", date: dateKey(), time: slots[0] ?? "19:00", guests: 2, seating: "any" as Booking["seating"], note: "" });
  const save = async () => {
    try {
      const b = await createBooking(f);
      await updateBooking(b.id, { status: "confirmed" });
      toast("success", "Booking added", `${b.id} · ${b.name}`);
      onClose();
    } catch (e) {
      toast("error", "Couldn't add booking", e instanceof Error ? e.message : undefined);
    }
  };
  return (
    <Modal open onClose={onClose} sheet={false} title="Add phone booking" footer={<button className="btn-primary w-full" onClick={save}>Save & confirm</button>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <input className="input" placeholder="Guest name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <input className="input" placeholder="Mobile" inputMode="numeric" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
        <input className="input" type="date" value={f.date} min={dateKey()} onChange={(e) => setF({ ...f, date: e.target.value })} />
        <select className="input" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })}>
          {slots.map((s) => (
            <option key={s} value={s}>
              {niceTime(s)}
            </option>
          ))}
        </select>
        <input className="input" type="number" min={1} max={state.settings.bookingMaxGuests} value={f.guests} onChange={(e) => setF({ ...f, guests: Number(e.target.value) })} />
        <select className="input" value={f.seating} onChange={(e) => setF({ ...f, seating: e.target.value as Booking["seating"] })}>
          <option value="any">Any seating</option>
          <option value="table">Table</option>
          <option value="majlis">Majlis</option>
        </select>
        <input className="input sm:col-span-2" placeholder="Note (optional)" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
      </div>
    </Modal>
  );
}
