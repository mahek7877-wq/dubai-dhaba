"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { BarChart3, BellRing, Bike, Boxes, CalendarDays, ChefHat, LayoutGrid, QrCode, Send, Settings as SettingsIcon, Users, UtensilsCrossed, Volume2, VolumeX } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { LockButton } from "@/components/LockButton";
import { useToast } from "@/components/ui/Toast";
import { markReportSent } from "@/lib/actions";
import { computeDailyReport } from "@/lib/analytics";
import { postWhatsApp } from "@/lib/notify";
import { playAlertBeep, playNewOrderChime, unlockAudio } from "@/lib/sound";
import { useAppState } from "@/lib/store";
import { cn, dateKey, waLink } from "@/lib/utils";
import { formatDailyReport } from "@/lib/whatsapp-format";
import { Analytics } from "./Analytics";
import { LiveOps } from "./LiveOps";
import { MenuManager } from "./MenuManager";
import { QRGenerator } from "./QRGenerator";
import { SettingsPanel } from "./SettingsPanel";
import { Bookings } from "./Bookings";
import { Inventory } from "./Inventory";
import { OnlineOrders } from "./OnlineOrders";
import { StaffManager } from "./StaffManager";
import { isLow } from "@/lib/inventory";
import { isOnlineOrder, isOpenOrder } from "@/lib/utils";

const TABS = [
  { id: "live", label: "Live Operations", short: "Live", icon: LayoutGrid },
  { id: "online", label: "Online Orders", short: "Online", icon: Bike },
  { id: "bookings", label: "Bookings", short: "Bookings", icon: CalendarDays },
  { id: "menu", label: "Menu & Stock", short: "Menu", icon: UtensilsCrossed },
  { id: "inventory", label: "Inventory", short: "Inventory", icon: Boxes },
  { id: "staff", label: "Staff & Tasks", short: "Staff", icon: Users },
  { id: "analytics", label: "Sales Analytics", short: "Sales", icon: BarChart3 },
  { id: "qr", label: "QR Generator", short: "QR", icon: QrCode },
  { id: "settings", label: "Settings", short: "Settings", icon: SettingsIcon },
] as const;
type TabId = (typeof TABS)[number]["id"];

export function AdminDashboard() {
  const state = useAppState();
  const params = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const tabParam = params.get("tab") as TabId | null;
  const tab: TabId = TABS.some((t) => t.id === tabParam) ? (tabParam as TabId) : "live";
  const [soundOn, setSoundOn] = useState(false);
  const [pendingReport, setPendingReport] = useState<string | null>(null);
  const seenOrders = useRef<Set<string> | null>(null);
  const seenCalls = useRef<Set<string> | null>(null);
  const seenClaims = useRef<Set<string> | null>(null);
  const seenBookings = useRef<Set<string> | null>(null);

  const setTab = (id: TabId) => router.replace(id === "live" ? "/admin" : `/admin?tab=${id}`, { scroll: false });

  // Live alerts: new orders, waiter calls, UPI payment claims
  useEffect(() => {
    if (!state) return;
    const orderIds = new Set(state.orders.map((o) => o.id));
    const callIds = new Set(state.waiterRequests.filter((r) => !r.resolved).map((r) => `${r.id}:${r.createdAt}`));
    const claimIds = new Set(state.sessions.filter((s) => s.paymentClaimedAt || s.paymentStatus === "requested").map((s) => `${s.id}:${s.paymentClaimedAt ?? s.billRequestedAt}`));
    if (seenOrders.current && seenCalls.current && seenClaims.current) {
      const newOrders = state.orders.filter((o) => !seenOrders.current!.has(o.id));
      const newCalls = state.waiterRequests.filter((r) => !r.resolved && !seenCalls.current!.has(`${r.id}:${r.createdAt}`));
      const newClaims = state.sessions.filter(
        (s) => (s.paymentClaimedAt || s.paymentStatus === "requested") && !seenClaims.current!.has(`${s.id}:${s.paymentClaimedAt ?? s.billRequestedAt}`),
      );
      newOrders.forEach((o) => toast("success", `New ${o.channel === "delivery" ? "🛵 delivery " : o.channel === "takeaway" ? "🥡 takeaway " : ""}order ${o.id}`, `${o.customer ? o.customer.name : `Table ${o.tableId}`} · ${o.lines.reduce((s, l) => s + l.qty, 0)} items`));
      newCalls.forEach((r) => toast("info", `🔔 ${r.tableId}: ${r.type}`));
      newClaims.forEach((s) =>
        toast("info", `💳 ${s.tableId}: ${s.paymentClaimedAt ? "UPI payment to verify" : s.paymentMode === "counter" ? "Paying at counter" : s.paymentMode === "cash" ? "Cash bill requested" : "Bill requested"}`),
      );
      if (soundOn) {
        if (newOrders.length) playNewOrderChime();
        else if (newCalls.length || newClaims.length) playAlertBeep();
      }
    }
    const bookingIds = new Set(state.bookings.map((b) => b.id));
    if (seenBookings.current) {
      const fresh = state.bookings.filter((b) => !seenBookings.current!.has(b.id));
      fresh.forEach((b) => toast("info", `📅 New booking ${b.id}`, `${b.name} · ${b.guests} guests · ${b.date} ${b.time}`));
      if (fresh.length && soundOn) playAlertBeep();
    }
    seenBookings.current = bookingIds;
    seenOrders.current = orderIds;
    seenCalls.current = callIds;
    seenClaims.current = claimIds;
  }, [state, soundOn, toast]);

  // Daily sales report at closing time
  const stateRef = useRef(state);
  stateRef.current = state;
  const attemptedDay = useRef<string | null>(null);
  useEffect(() => {
    const check = async () => {
      const s = stateRef.current;
      if (!s?.settings.autoSendDailyReport) return;
      const today = dateKey();
      if (s.reportsSent.includes(today) || attemptedDay.current === today) return;
      const [h, m] = s.settings.closingTime.split(":").map(Number);
      const close = new Date();
      close.setHours(h || 23, m || 0, 0, 0);
      if (Date.now() < close.getTime()) return;
      attemptedDay.current = today;
      const text = formatDailyReport(computeDailyReport(s, today), s.settings);
      const res = await postWhatsApp("daily-report", text, s.settings.ownerWhatsapp);
      if (res.sent) {
        await markReportSent(today);
        toast("success", "Daily sales report sent on WhatsApp");
      } else {
        setPendingReport(text);
      }
    };
    const first = setTimeout(check, 3000);
    const t = setInterval(check, 60000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [toast]);

  if (!state) return <div className="flex min-h-screen items-center justify-center text-charcoal-400">Loading dashboard…</div>;

  const openCalls = state.waiterRequests.filter((r) => !r.resolved).length;
  const badges: Partial<Record<TabId, number>> = {
    online: state.orders.filter((o) => isOnlineOrder(o) && isOpenOrder(o)).length,
    bookings: state.bookings.filter((b) => b.status === "pending").length,
    inventory: state.ingredients.filter((i) => isLow(i) && state.recipes.some((r) => r.ingredients.some((x) => x.ingredientId === i.id))).length,
  };

  return (
    <div className="min-h-screen bg-charcoal-50">
      <header className="no-print sticky top-0 z-40 border-b border-emerald-950 bg-emerald-900 text-white shadow">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3">
          <Logo light />
          <span className="hidden rounded-md bg-white/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-gold-300 md:inline">Owner Admin</span>
          <div className="ml-auto flex items-center gap-2">
            {openCalls > 0 && (
              <button onClick={() => setTab("live")} className="flex animate-pulseRing items-center gap-1.5 rounded-xl bg-red-600 px-3 py-2 text-xs font-bold">
                <BellRing className="h-4 w-4" /> {openCalls}
              </button>
            )}
            <Link href="/kitchen" target="_blank" className="btn hidden bg-white/10 px-3 text-white hover:bg-white/20 sm:inline-flex">
              <ChefHat className="h-4 w-4" /> KDS
            </Link>
            <Link href="/waiter" target="_blank" className="btn hidden bg-white/10 px-3 text-white hover:bg-white/20 md:inline-flex">
              <BellRing className="h-4 w-4" /> Waiter
            </Link>
            <button
              onClick={async () => (soundOn ? setSoundOn(false) : setSoundOn(await unlockAudio()))}
              className={cn("btn px-3", soundOn ? "bg-gold-400 text-emerald-950" : "bg-white/10 text-white")}
              title="Alert sounds"
            >
              {soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>
            <LockButton />
          </div>
        </div>
        <nav className="no-scrollbar mx-auto flex max-w-7xl gap-1 overflow-x-auto px-3">
          {TABS.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={cn(
                  "flex shrink-0 items-center gap-2 rounded-t-xl px-4 py-2.5 text-sm font-semibold transition",
                  tab === t.id ? "bg-charcoal-50 text-emerald-900" : "text-white/70 hover:bg-white/10 hover:text-white",
                )}
              >
                <Icon className="h-4 w-4" />
                <span className="hidden sm:inline">{t.label}</span>
                <span className="sm:hidden">{t.short}</span>
                {badges[t.id] ? (
                  <span className={cn("rounded-full px-1.5 text-[10px] font-extrabold", t.id === "inventory" ? "bg-red-600 text-white" : "bg-gold-400 text-emerald-950")}>{badges[t.id]}</span>
                ) : null}
              </button>
            );
          })}
        </nav>
      </header>

      {pendingReport && (
        <div className="no-print mx-auto mt-4 flex max-w-7xl flex-wrap items-center gap-3 px-4">
          <div className="flex w-full flex-wrap items-center gap-3 rounded-2xl bg-gold-50 p-3 ring-1 ring-gold-300">
            <Send className="h-5 w-5 text-gold-700" />
            <p className="flex-1 text-sm font-semibold text-gold-700">It&apos;s closing time — today&apos;s sales report is ready.</p>
            <a
              href={waLink(state.settings.ownerWhatsapp, pendingReport)}
              target="_blank"
              rel="noopener noreferrer"
              className="btn bg-[#25D366] text-white"
              onClick={async () => {
                await markReportSent(dateKey());
                setPendingReport(null);
              }}
            >
              Send on WhatsApp
            </a>
            <button className="btn-ghost" onClick={() => setPendingReport(null)}>
              Later
            </button>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-7xl p-4">
        {tab === "live" && <LiveOps state={state} />}
        {tab === "online" && <OnlineOrders state={state} can={{ update: true, pay: true, cancel: true }} by="Owner" />}
        {tab === "bookings" && <Bookings state={state} canEdit />}
        {tab === "menu" && <MenuManager state={state} />}
        {tab === "inventory" && <Inventory state={state} />}
        {tab === "staff" && <StaffManager state={state} />}
        {tab === "analytics" && <Analytics state={state} />}
        {tab === "qr" && <QRGenerator state={state} />}
        {tab === "settings" && <SettingsPanel state={state} />}
      </main>
    </div>
  );
}
