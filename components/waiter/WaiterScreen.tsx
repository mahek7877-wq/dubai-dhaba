"use client";

import { useEffect, useRef, useState } from "react";
import { Banknote, BellRing, Check, CheckCheck, Clock, Hourglass, Smartphone, Store, UtensilsCrossed, Volume2, VolumeX } from "lucide-react";
import { Logo } from "@/components/Logo";
import { LockButton } from "@/components/LockButton";
import { useToast } from "@/components/ui/Toast";
import { advanceOrder, markSessionPaid, resolveWaiterRequest, sessionOrders } from "@/lib/actions";
import { ONLINE_TABLE_ID, TABLES } from "@/lib/config";
import { playAlertBeep, playNewOrderChime, unlockAudio } from "@/lib/sound";
import { useAppState, useNow } from "@/lib/store";
import type { AppState, TableSession } from "@/lib/types";
import { cn, computeBill, formatElapsed, formatINR, lineLabel, linesSubtotal, orderPlace } from "@/lib/utils";

const SECTION_KEY = "dubai-dhaba:waiter-section";

/** Shared waiter device: live Call-Waiter alerts, bill requests and dishes ready to serve. */
export function WaiterScreen() {
  const state = useAppState();
  const toast = useToast();
  const now = useNow(1000);
  const [soundOn, setSoundOn] = useState(false);
  const [section, setSection] = useState<string[]>([]);
  const [pickSection, setPickSection] = useState(false);
  const seen = useRef<Set<string> | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(SECTION_KEY);
      if (raw) setSection(JSON.parse(raw) as string[]);
    } catch {}
  }, []);
  const saveSection = (s: string[]) => {
    setSection(s);
    try {
      localStorage.setItem(SECTION_KEY, JSON.stringify(s));
    } catch {}
  };
  const inSection = (t: string) => section.length === 0 || section.includes(t);

  const calls = state ? state.waiterRequests.filter((r) => !r.resolved && r.type !== "Bring Bill (Cash)" && inSection(r.tableId)).sort((a, b) => a.createdAt - b.createdAt) : [];
  const bills = state
    ? state.sessions.filter((s) => s.status === "active" && s.tableId !== ONLINE_TABLE_ID && s.paymentStatus === "requested" && inSection(s.tableId)).sort((a, b) => (a.billRequestedAt ?? 0) - (b.billRequestedAt ?? 0))
    : [];
  const ready = state ? state.orders.filter((o) => o.status === "ready" && (o.tableId === ONLINE_TABLE_ID ? section.length === 0 : inSection(o.tableId))).sort((a, b) => (a.readyAt ?? 0) - (b.readyAt ?? 0)) : [];

  // Alerts for anything new
  useEffect(() => {
    if (!state) return;
    const keys = new Set([...calls.map((c) => `c:${c.id}:${c.createdAt}`), ...bills.map((b) => `b:${b.id}:${b.billRequestedAt}:${b.paymentClaimedAt ?? ""}`), ...ready.map((o) => `r:${o.id}`)]);
    if (seen.current) {
      const fresh = [...keys].filter((k) => !seen.current!.has(k));
      if (fresh.length) {
        fresh.forEach((k) => {
          if (k.startsWith("c:")) {
            const c = calls.find((x) => k.startsWith(`c:${x.id}:`));
            if (c) toast("info", `🔔 ${c.tableId}: ${c.type}`);
          } else if (k.startsWith("r:")) {
            const o = ready.find((x) => k === `r:${x.id}`);
            if (o) toast("success", `🍽 Ready: ${orderPlace(o)}`, o.id);
          } else {
            const b = bills.find((x) => k.startsWith(`b:${x.id}:`));
            if (b) toast("info", `🧾 ${b.tableId}: bill requested`);
          }
        });
        if (soundOn) (fresh.some((k) => k.startsWith("r:")) ? playNewOrderChime : playAlertBeep)();
      }
    }
    seen.current = keys;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, section.join(",")]);

  if (!state) return <div className="min-h-screen bg-charcoal-950" />;

  return (
    <div className="min-h-screen bg-charcoal-950 text-white">
      <header className="sticky top-0 z-30 flex flex-wrap items-center gap-2 border-b border-white/10 bg-charcoal-900 px-4 py-3">
        <Logo light subtitle={false} />
        <span className="rounded-md bg-gold-400/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-gold-300">Waiter</span>
        <div className="ml-auto flex items-center gap-2">
          <button onClick={() => setPickSection((v) => !v)} className="btn bg-white/10 px-3 text-xs text-white">
            {section.length ? `My tables: ${section.join(", ")}` : "All tables"}
          </button>
          <button
            onClick={async () => (soundOn ? setSoundOn(false) : setSoundOn(await unlockAudio()))}
            className={cn("btn px-3", soundOn ? "bg-emerald-700 text-white" : "animate-pulseRing bg-gold-400 text-emerald-950")}
          >
            {soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            <span className="hidden sm:inline">{soundOn ? "Sound on" : "Enable sound"}</span>
          </button>
          <LockButton />
        </div>
      </header>

      {pickSection && (
        <div className="border-b border-white/10 bg-charcoal-900 px-4 py-3">
          <p className="mb-2 text-xs text-white/60">Tap your tables (none selected = all tables). Saved on this device.</p>
          <div className="flex flex-wrap gap-1.5">
            {TABLES.map((t) => {
              const on = section.includes(t.id);
              return (
                <button
                  key={t.id}
                  onClick={() => saveSection(on ? section.filter((x) => x !== t.id) : [...section, t.id])}
                  className={cn("w-12 rounded-lg py-2 text-sm font-bold", on ? "bg-gold-400 text-emerald-950" : "bg-white/10")}
                >
                  {t.id}
                </button>
              );
            })}
            <button onClick={() => saveSection([])} className="rounded-lg bg-white/5 px-3 text-xs">
              Clear
            </button>
          </div>
        </div>
      )}

      <div className="grid gap-4 p-4 lg:grid-cols-3">
        <Column title="Call Waiter" count={calls.length} color="bg-red-500" icon={BellRing} empty="No requests">
          {calls.map((c) => (
            <div key={c.id} className={cn("flex items-center gap-3 rounded-2xl p-3", now - c.createdAt > 3 * 60000 ? "bg-red-600" : "bg-white text-charcoal-900")}>
              <span className="font-display text-3xl font-extrabold">{c.tableId}</span>
              <div className="min-w-0 flex-1">
                <p className="text-lg font-bold">{c.type}</p>
                <p className="flex items-center gap-1 text-xs opacity-70">
                  <Clock className="h-3 w-3" /> {formatElapsed(now - c.createdAt)} ago
                </p>
              </div>
              <button onClick={() => resolveWaiterRequest(c.id)} className="btn bg-emerald-700 px-4 py-3 text-white">
                <Check className="h-5 w-5" /> Done
              </button>
            </div>
          ))}
        </Column>

        <Column title="Bill Requests" count={bills.length} color="bg-gold-400" icon={Banknote} empty="No bills requested">
          {bills.map((s) => (
            <BillCard key={s.id} s={s} state={state} now={now} />
          ))}
        </Column>

        <Column title="Ready to Serve" count={ready.length} color="bg-emerald-500" icon={UtensilsCrossed} empty="Nothing waiting at the pass">
          {ready.map((o) => (
            <div key={o.id} className="rounded-2xl bg-white p-3 text-charcoal-900">
              <div className="mb-1 flex items-center gap-2">
                <span className="font-display text-2xl font-extrabold text-emerald-900">{orderPlace(o)}</span>
                <span className="font-mono text-xs text-charcoal-400">{o.id}</span>
                <span className="ml-auto text-xs text-charcoal-600">ready {formatElapsed(now - (o.readyAt ?? now))} ago</span>
              </div>
              <ul className="mb-2 text-sm">
                {o.lines.map((l) => (
                  <li key={l.lineId}>
                    <b>{l.qty}×</b> {lineLabel(l)}
                  </li>
                ))}
              </ul>
              <button onClick={() => advanceOrder(o.id)} className="btn w-full bg-emerald-800 py-3 text-white">
                <CheckCheck className="h-5 w-5" /> {o.channel === "delivery" ? "Handed to delivery" : o.channel === "takeaway" ? "Picked up" : "Served"}
              </button>
            </div>
          ))}
        </Column>
      </div>
    </div>
  );
}

function Column({
  title,
  count,
  color,
  icon: Icon,
  empty,
  children,
}: {
  title: string;
  count: number;
  color: string;
  icon: React.ComponentType<{ className?: string }>;
  empty: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl bg-charcoal-900/60 p-3 ring-1 ring-white/5">
      <h2 className="mb-3 flex items-center gap-2 px-1 text-sm font-bold uppercase tracking-wider text-white/70">
        <span className={cn("h-2.5 w-2.5 rounded-full", color)} />
        <Icon className="h-4 w-4" /> {title}
        <span className="ml-auto rounded-full bg-white/10 px-2 py-0.5 text-xs">{count}</span>
      </h2>
      <div className="space-y-3">{count === 0 ? <p className="py-10 text-center text-sm text-white/30">{empty}</p> : children}</div>
    </section>
  );
}

function BillCard({ s, state, now }: { s: TableSession; state: AppState; now: number }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const orders = sessionOrders(state, s.id);
  const total = computeBill(orders.reduce((a, o) => a + linesSubtotal(o.lines), 0), state.settings.gstRate).total;
  const mode = s.paymentClaimedAt ? "verify" : s.paymentMode;
  const collect = async () => {
    if (!window.confirm(`Collected ${formatINR(total)} cash from ${s.tableId}?`)) return;
    setBusy(true);
    try {
      await markSessionPaid(s.id, "cash", total);
      toast("success", `${s.tableId} paid in cash`, formatINR(total));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="rounded-2xl bg-white p-3 text-charcoal-900">
      <div className="flex items-center gap-3">
        <span className="font-display text-3xl font-extrabold text-emerald-900">{s.tableId}</span>
        <div className="flex-1">
          <p className="text-xl font-extrabold">{formatINR(total)}</p>
          <p className="flex items-center gap-1 text-xs font-semibold text-charcoal-600">
            {mode === "cash" ? <Banknote className="h-3.5 w-3.5" /> : mode === "counter" ? <Store className="h-3.5 w-3.5" /> : mode === "verify" ? <Hourglass className="h-3.5 w-3.5" /> : <Smartphone className="h-3.5 w-3.5" />}
            {mode === "cash" ? "Cash at table — bring the bill" : mode === "counter" ? "Paying at counter" : mode === "verify" ? `UPI paid? Check${s.paymentRef ? ` UTR ${s.paymentRef}` : ""}` : "Paying online"}
            {s.billRequestedAt ? ` · ${formatElapsed(now - s.billRequestedAt)}` : ""}
          </p>
        </div>
      </div>
      {mode === "cash" && (
        <button onClick={collect} disabled={busy} className="btn mt-2 w-full bg-gold-400 py-3 text-emerald-950">
          <Banknote className="h-5 w-5" /> Cash collected
        </button>
      )}
    </div>
  );
}
