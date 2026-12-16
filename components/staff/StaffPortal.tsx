"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { BarChart3, Bike, Boxes, CalendarDays, ClipboardList, Delete, LayoutGrid, LogOut, UtensilsCrossed, Volume2, VolumeX } from "lucide-react";
import { Logo } from "@/components/Logo";
import { useToast } from "@/components/ui/Toast";
import { Analytics } from "@/components/admin/Analytics";
import { Bookings } from "@/components/admin/Bookings";
import { Inventory } from "@/components/admin/Inventory";
import { LiveOps } from "@/components/admin/LiveOps";
import { MenuManager } from "@/components/admin/MenuManager";
import { OnlineOrders } from "@/components/admin/OnlineOrders";
import { TaskBoard } from "@/components/admin/StaffManager";
import { staffLogin, staffLogout } from "@/lib/actions";
import { ROLE_LABEL } from "@/lib/inventory-data";
import { playAlertBeep, unlockAudio } from "@/lib/sound";
import { isRemote, useAppState } from "@/lib/store";
import type { AppState, Permission, StaffMember } from "@/lib/types";
import { cn, isOnlineOrder, isOpenOrder } from "@/lib/utils";

const SESSION_KEY = "dubai-dhaba:staff-session";
const SESSION_HOURS = 16;

type Tab = "tasks" | "tables" | "online" | "bookings" | "menu" | "inventory" | "sales";

export function StaffPortal() {
  const state = useAppState();
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (raw) {
        const s = JSON.parse(raw) as { id: string; at: number };
        if (Date.now() - s.at < SESSION_HOURS * 3600000) setSessionId(s.id);
        else localStorage.removeItem(SESSION_KEY);
      }
    } catch {}
    setReady(true);
  }, []);

  const me = state && sessionId ? state.staff.find((s) => s.id === sessionId && s.active) : undefined;

  const logout = () => {
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {}
    setSessionId(null);
    void staffLogout();
  };

  if (!state || !ready) return <div className="flex min-h-screen items-center justify-center text-charcoal-400">Loading…</div>;
  if (!me)
    return (
      <Login
        state={state}
        onLogin={(m) => {
          try {
            localStorage.setItem(SESSION_KEY, JSON.stringify({ id: m.id, at: Date.now() }));
          } catch {}
          setSessionId(m.id);
        }}
      />
    );
  return <Portal state={state} me={me} onLogout={logout} />;
}

// ------------------------------------------------------------------ Login

type LoginName = Pick<StaffMember, "id" | "name" | "role">;

function Login({ state, onLogin }: { state: AppState; onLogin: (m: Pick<StaffMember, "id">) => void }) {
  const toast = useToast();
  const [who, setWho] = useState<LoginName | null>(null);
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  // With the database, staff details are private: the login screen gets names only.
  const [remoteStaff, setRemoteStaff] = useState<LoginName[] | null>(null);
  useEffect(() => {
    if (!isRemote()) return;
    fetch("/api/staff/list", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { staff?: LoginName[] }) => setRemoteStaff(d.staff ?? []))
      .catch(() => setRemoteStaff([]));
  }, []);
  const staff: LoginName[] = isRemote() ? remoteStaff ?? [] : state.staff.filter((s) => s.active);

  const submit = async (p: string) => {
    if (!who) return;
    setBusy(true);
    try {
      const m = await staffLogin(who.id, p);
      onLogin(m);
    } catch (e) {
      toast("error", "Login failed", e instanceof Error ? e.message : undefined);
      setPin("");
    } finally {
      setBusy(false);
    }
  };

  const press = (d: string) => {
    if (busy) return;
    const next = (pin + d).slice(0, 6);
    setPin(next);
  };

  return (
    <main className="arabesque flex min-h-screen flex-col items-center bg-emerald-950 px-4 py-10 text-white">
      <Logo light />
      <h1 className="mt-6 font-display text-3xl font-bold text-gold-300">Staff Login</h1>
      {!who ? (
        <div className="mt-6 w-full max-w-md">
          {staff.length === 0 ? (
            <p className="rounded-2xl bg-white/10 p-5 text-center text-sm text-white/80">No staff accounts yet. Ask the owner to add you in Admin → Staff & Tasks.</p>
          ) : (
            <>
              <p className="mb-3 text-center text-sm text-white/70">Tap your name</p>
              <div className="grid grid-cols-2 gap-3">
                {staff.map((s) => (
                  <button key={s.id} onClick={() => setWho(s)} className="rounded-2xl bg-white/10 p-4 text-left ring-1 ring-gold-400/20 transition hover:bg-white/15">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gold-400 font-bold text-emerald-950">{s.name.charAt(0).toUpperCase()}</span>
                    <p className="mt-2 font-bold">{s.name}</p>
                    <p className="text-xs text-white/60">{ROLE_LABEL[s.role]}</p>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="mt-6 w-full max-w-xs text-center">
          <p className="text-lg font-bold">{who.name}</p>
          <p className="text-sm text-white/60">Enter your PIN</p>
          <div className="my-5 flex justify-center gap-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <span key={i} className={cn("h-3.5 w-3.5 rounded-full", i < pin.length ? "bg-gold-400" : "bg-white/20")} />
            ))}
          </div>
          <div className="grid grid-cols-3 gap-3">
            {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
              <button key={d} onClick={() => press(d)} className="rounded-2xl bg-white/10 py-4 text-2xl font-bold hover:bg-white/20">
                {d}
              </button>
            ))}
            <button onClick={() => (pin ? setPin(pin.slice(0, -1)) : setWho(null))} className="rounded-2xl bg-white/5 py-4 text-sm font-semibold" aria-label="Back">
              {pin ? <Delete className="mx-auto h-6 w-6" /> : "Back"}
            </button>
            <button onClick={() => press("0")} className="rounded-2xl bg-white/10 py-4 text-2xl font-bold hover:bg-white/20">
              0
            </button>
            <button onClick={() => submit(pin)} disabled={pin.length < 4 || busy} className="rounded-2xl bg-gold-400 py-4 text-sm font-extrabold text-emerald-950 disabled:opacity-40">
              {busy ? "…" : "Login"}
            </button>
          </div>
        </div>
      )}
    </main>
  );
}

// ------------------------------------------------------------------ Portal

function Portal({ state, me, onLogout }: { state: AppState; me: StaffMember; onLogout: () => void }) {
  const toast = useToast();
  const perms = state.rolePermissions[me.role];
  const can = (p: Permission) => perms.includes(p);
  const [soundOn, setSoundOn] = useState(false);

  const tabs = useMemo(() => {
    const t: { id: Tab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [{ id: "tasks", label: "My Tasks", icon: ClipboardList }];
    if (can("viewTables")) t.push({ id: "tables", label: "Tables & Calls", icon: LayoutGrid });
    if (can("manageOnlineOrders")) t.push({ id: "online", label: "Online Orders", icon: Bike });
    if (can("manageBookings")) t.push({ id: "bookings", label: "Bookings", icon: CalendarDays });
    if (can("menuStock")) t.push({ id: "menu", label: "Menu Stock", icon: UtensilsCrossed });
    if (can("inventoryStock")) t.push({ id: "inventory", label: "Inventory", icon: Boxes });
    if (can("viewSales")) t.push({ id: "sales", label: "Sales", icon: BarChart3 });
    return t;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [perms.join(",")]);
  const [tab, setTab] = useState<Tab>(can("viewTables") ? "tables" : "tasks");
  const active = tabs.some((t) => t.id === tab) ? tab : "tasks";

  const section = me.role === "waiter" ? me.tables : [];
  const inSection = (tableId: string) => section.length === 0 || section.includes(tableId);
  const myTasks = state.tasks.filter((t) => t.status !== "done" && (t.assigneeId === me.id || t.assigneeId === `role:${me.role}`));
  const myCalls = state.waiterRequests.filter((r) => !r.resolved && inSection(r.tableId));

  // Alerts: new waiter calls in my section and newly assigned tasks
  const seenCalls = useRef<Set<string> | null>(null);
  const seenTasks = useRef<Set<string> | null>(null);
  useEffect(() => {
    const callIds = new Set(myCalls.map((r) => `${r.id}:${r.createdAt}`));
    const taskIds = new Set(myTasks.map((t) => t.id));
    if (seenCalls.current && seenTasks.current) {
      const newCalls = myCalls.filter((r) => !seenCalls.current!.has(`${r.id}:${r.createdAt}`));
      const newTasks = myTasks.filter((t) => !seenTasks.current!.has(t.id));
      if (can("viewTables")) newCalls.forEach((r) => toast("info", `🔔 ${r.tableId}: ${r.type}`));
      newTasks.forEach((t) => toast("info", "📋 New task", t.title));
      if (soundOn && (newCalls.length || newTasks.length)) playAlertBeep();
    }
    seenCalls.current = callIds;
    seenTasks.current = taskIds;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  const badge: Partial<Record<Tab, number>> = {
    tasks: myTasks.length,
    tables: can("viewTables") ? myCalls.length : 0,
    online: state.orders.filter((o) => isOnlineOrder(o) && isOpenOrder(o)).length,
    bookings: state.bookings.filter((b) => b.status === "pending").length,
  };

  return (
    <div className="min-h-screen bg-charcoal-50">
      <header className="sticky top-0 z-40 bg-emerald-900 text-white shadow">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3">
          <Logo light subtitle={false} />
          <div className="ml-auto text-right leading-tight">
            <p className="text-sm font-bold">{me.name}</p>
            <p className="text-[11px] text-gold-300">
              {ROLE_LABEL[me.role]}
              {me.role === "waiter" && section.length ? ` · ${section.join(", ")}` : ""}
            </p>
          </div>
          <button
            onClick={async () => (soundOn ? setSoundOn(false) : setSoundOn(await unlockAudio()))}
            className={cn("btn px-3", soundOn ? "bg-gold-400 text-emerald-950" : "bg-white/10 text-white")}
            title="Alert sound"
          >
            {soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>
          <button onClick={onLogout} className="btn bg-white/10 px-3 text-white" title="Log out">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
        <nav className="no-scrollbar mx-auto flex max-w-7xl gap-1 overflow-x-auto px-3">
          {tabs.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={cn("flex shrink-0 items-center gap-2 rounded-t-xl px-4 py-2.5 text-sm font-semibold", active === t.id ? "bg-charcoal-50 text-emerald-900" : "text-white/70 hover:bg-white/10")}
              >
                <Icon className="h-4 w-4" /> {t.label}
                {badge[t.id] ? <span className="rounded-full bg-gold-400 px-1.5 text-[10px] font-extrabold text-emerald-950">{badge[t.id]}</span> : null}
              </button>
            );
          })}
        </nav>
      </header>
      <main className="mx-auto max-w-7xl p-4">
        {active === "tasks" && <TaskBoard state={state} canCreate={can("assignTasks")} by={me.name} forStaff={me} />}
        {active === "tables" && (
          <LiveOps
            state={state}
            section={section}
            by={me.name}
            can={{
              resolveCalls: can("resolveCalls"),
              updateOrders: can("updateOrders"),
              collectPayments: can("collectPayments"),
              closeTables: can("closeTables"),
              cancelOrders: can("cancelOrders"),
            }}
          />
        )}
        {active === "online" && <OnlineOrders state={state} by={me.name} can={{ update: can("updateOrders"), pay: can("collectPayments"), cancel: can("cancelOrders") }} />}
        {active === "bookings" && <Bookings state={state} canEdit />}
        {active === "menu" && <MenuManager state={state} stockOnly />}
        {active === "inventory" && <Inventory state={state} mode="staff" by={me.name} />}
        {active === "sales" && <Analytics state={state} />}
      </main>
    </div>
  );
}
