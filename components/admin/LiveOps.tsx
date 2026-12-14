"use client";

import { useState } from "react";
import { Banknote, BellRing, Check, CheckCircle2, ChefHat, Clock, DoorClosed, ExternalLink, Smartphone, Store } from "lucide-react";
import Link from "next/link";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { ProgressTracker } from "@/components/customer/MenuBits";
import { activeSession, cancelOrder, closeSession, markSessionPaid, resolveWaiterRequest, sessionOrders, setOrderStatus } from "@/lib/actions";
import { KDS_LATE_MIN, KDS_WARN_MIN, ONLINE_TABLE_ID, seatsLabel, TABLES } from "@/lib/config";
import { useNow } from "@/lib/store";
import type { AppState, OrderStatus, PaymentMode, TableDef, TableSession } from "@/lib/types";
import { aggregateLines, cn, computeBill, formatElapsed, formatINR, formatTime, isOpenOrder, lineLabel, linesSubtotal, orderPlace } from "@/lib/utils";

type TableStatus = "free" | "ordering" | "bill" | "verify" | "paid";

function tableStatus(s?: TableSession): TableStatus {
  if (!s) return "free";
  if (s.paymentStatus === "paid") return "paid";
  if (s.paymentClaimedAt) return "verify";
  if (s.paymentStatus === "requested") return "bill";
  return "ordering";
}

const STATUS_UI: Record<TableStatus, { label: string; cls: string }> = {
  free: { label: "Free", cls: "bg-white text-charcoal-400 ring-charcoal-200" },
  ordering: { label: "Dining", cls: "bg-emerald-50 text-emerald-900 ring-emerald-600" },
  bill: { label: "Bill requested", cls: "bg-gold-50 text-gold-700 ring-gold-400" },
  verify: { label: "Verify UPI", cls: "bg-fuchsia-50 text-fuchsia-700 ring-fuchsia-500" },
  paid: { label: "Paid — close", cls: "bg-sky-50 text-sky-700 ring-sky-500" },
};

const MODE_LABEL: Record<PaymentMode, string> = { online: "UPI / Online", cash: "Cash at table", counter: "Pay at counter" };

export interface LiveCan {
  resolveCalls: boolean;
  updateOrders: boolean;
  collectPayments: boolean;
  closeTables: boolean;
  cancelOrders: boolean;
}
const ALL_CAN: LiveCan = { resolveCalls: true, updateOrders: true, collectPayments: true, closeTables: true, cancelOrders: true };

/** `section`: a waiter's tables (empty/undefined = all). */
export function LiveOps({ state, can = ALL_CAN, section, by = "Owner" }: { state: AppState; can?: LiveCan; section?: string[]; by?: string }) {
  const inSection = (tableId: string) => !section || section.length === 0 || section.includes(tableId);
  const now = useNow(1000);
  const [openTable, setOpenTable] = useState<TableDef | null>(null);
  const calls = state.waiterRequests.filter((r) => !r.resolved && inSection(r.tableId)).sort((a, b) => a.createdAt - b.createdAt);
  const activeOrders = state.orders.filter((o) => isOpenOrder(o)).sort((a, b) => a.createdAt - b.createdAt);
  const sessions = state.sessions.filter((s) => s.status === "active");
  const billQueue = sessions.filter((s) => s.paymentStatus === "requested" && s.tableId !== ONLINE_TABLE_ID);

  const runningTotal = sessions.reduce((sum, s) => sum + computeBill(sessionOrders(state, s.id).reduce((a, o) => a + linesSubtotal(o.lines), 0), state.settings.gstRate).total, 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Occupied tables" value={`${sessions.length}/${TABLES.length}`} />
        <Kpi label="Orders in kitchen" value={activeOrders.length} />
        <Kpi label="Waiter calls" value={calls.length} alert={calls.length > 0} />
        <Kpi label="Running bills" value={formatINR(runningTotal)} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Waiter alerts */}
        <section className="card p-4 lg:col-span-1">
          <h2 className="mb-3 flex items-center gap-2 font-display text-lg font-bold text-emerald-900">
            <BellRing className="h-5 w-5 text-gold-500" /> Call Waiter Alerts
          </h2>
          {calls.length === 0 ? (
            <p className="py-6 text-center text-sm text-charcoal-400">All calm — no pending requests ✨</p>
          ) : (
            <ul className="space-y-2">
              {calls.map((r) => {
                const mins = (now - r.createdAt) / 60000;
                return (
                  <li key={r.id} className={cn("flex items-center gap-3 rounded-xl p-3 ring-1", mins > 3 ? "bg-red-50 ring-red-300" : "bg-gold-50 ring-gold-300")}>
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-900 font-display text-sm font-bold text-gold-300">{r.tableId}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold">{r.type}</p>
                      <p className="text-xs text-charcoal-600">{formatElapsed(now - r.createdAt)} ago</p>
                    </div>
                    <button className="btn-primary px-3 py-2" disabled={!can.resolveCalls} title={can.resolveCalls ? "" : "Not allowed for your role"} onClick={() => resolveWaiterRequest(r.id)}>
                      <Check className="h-4 w-4" /> Resolve
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {billQueue.length > 0 && (
            <>
              <h3 className="mb-2 mt-5 text-xs font-bold uppercase tracking-wider text-charcoal-600">Payment queue</h3>
              <ul className="space-y-2">
                {billQueue.map((s) => (
                  <li key={s.id}>
                    <button
                      onClick={() => setOpenTable(TABLES.find((t) => t.id === s.tableId) ?? null)}
                      className="flex w-full items-center gap-3 rounded-xl bg-white p-3 text-left ring-1 ring-charcoal-200 hover:ring-emerald-700"
                    >
                      <span className="font-display text-base font-bold text-emerald-900">{s.tableId}</span>
                      <span className="flex-1 text-xs text-charcoal-600">
                        {s.paymentClaimedAt ? "Customer says UPI paid — verify" : s.paymentMode ? MODE_LABEL[s.paymentMode] : "Bill requested"}
                        {s.paymentRef ? ` · UTR ${s.paymentRef}` : ""}
                      </span>
                      <span className="text-xs font-bold text-gold-700">Open →</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        {/* Tables grid */}
        <section className="card p-4 lg:col-span-2">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h2 className="font-display text-lg font-bold text-emerald-900">Tables & Majlis</h2>
            <div className="ml-auto flex flex-wrap gap-2 text-[11px]">
              {(Object.keys(STATUS_UI) as TableStatus[]).map((k) => (
                <span key={k} className={cn("rounded-full px-2 py-0.5 font-semibold ring-1", STATUS_UI[k].cls)}>
                  {STATUS_UI[k].label}
                </span>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {TABLES.filter((t) => inSection(t.id)).map((t) => {
              const ses = activeSession(state, t.id);
              const st = tableStatus(ses);
              const orders = ses ? sessionOrders(state, ses.id) : [];
              const total = computeBill(orders.reduce((a, o) => a + linesSubtotal(o.lines), 0), state.settings.gstRate).total;
              const cooking = orders.filter((o) => isOpenOrder(o)).length;
              const call = calls.some((c) => c.tableId === t.id);
              return (
                <button
                  key={t.id}
                  onClick={() => setOpenTable(t)}
                  className={cn("relative rounded-xl p-2.5 text-left ring-2 transition hover:-translate-y-0.5", STATUS_UI[st].cls, t.kind === "majlis" && "sm:col-span-1")}
                >
                  {call && <BellRing className="absolute right-1.5 top-1.5 h-4 w-4 animate-bounce text-red-600" />}
                  <p className="font-display text-xl font-extrabold leading-none">{t.id}</p>
                  <p className="text-[10px] uppercase tracking-wide opacity-70">{t.kind === "majlis" ? `Majlis · ${seatsLabel(t)}` : seatsLabel(t)}</p>
                  {ses ? (
                    <>
                      <p className="mt-1.5 text-sm font-bold text-charcoal-900">{formatINR(total)}</p>
                      <p className="text-[10px] font-semibold">
                        {STATUS_UI[st].label}
                        {cooking ? ` · ${cooking} cooking` : ""}
                      </p>
                    </>
                  ) : (
                    <p className="mt-1.5 text-xs">Available</p>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Ongoing orders */}
      <section className="card p-4">
        <div className="mb-3 flex items-center gap-2">
          <h2 className="flex items-center gap-2 font-display text-lg font-bold text-emerald-900">
            <ChefHat className="h-5 w-5 text-gold-500" /> Ongoing Orders
          </h2>
          <Link href="/kitchen" target="_blank" className="ml-auto flex items-center gap-1 text-xs font-semibold text-emerald-800 hover:underline">
            Open KDS <ExternalLink className="h-3 w-3" />
          </Link>
        </div>
        {activeOrders.length === 0 ? (
          <p className="py-6 text-center text-sm text-charcoal-400">No orders in progress.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-charcoal-100 text-left text-xs uppercase tracking-wide text-charcoal-400">
                  <th className="py-2">Order</th>
                  <th>Table</th>
                  <th>Items</th>
                  <th>Elapsed</th>
                  <th className="w-48">Status</th>
                  <th className="text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {activeOrders.map((o) => {
                  const mins = (now - o.createdAt) / 60000;
                  return (
                    <tr key={o.id} className="border-b border-charcoal-50 align-top">
                      <td className="py-2.5 font-mono font-semibold">{o.id}</td>
                      <td className="font-bold text-emerald-900">{orderPlace(o)}</td>
                      <td className="max-w-xs text-xs text-charcoal-600">{o.lines.map((l) => `${l.qty}× ${lineLabel(l)}`).join(", ")}</td>
                      <td>
                        <span className={cn("font-mono text-xs font-bold", mins >= KDS_LATE_MIN ? "text-red-600" : mins >= KDS_WARN_MIN ? "text-yellow-600" : "text-charcoal-600")}>
                          {formatElapsed(now - o.createdAt)}
                        </span>
                      </td>
                      <td>
                        <select
                          className="input py-1.5 text-xs"
                          value={o.status}
                          disabled={!can.updateOrders}
                          onChange={(e) => {
                            const v = e.target.value as OrderStatus;
                            if (v === "cancelled") {
                              const reason = window.prompt(`Cancel ${o.id}? Reason:`, "Customer changed mind");
                              if (reason !== null) void cancelOrder(o.id, reason, by);
                              return;
                            }
                            void setOrderStatus(o.id, v);
                          }}
                        >
                          <option value="received">Order Received</option>
                          <option value="preparing">Preparing</option>
                          <option value="ready">Ready</option>
                          <option value="served">Served</option>
                          {can.cancelOrders && <option value="cancelled">✕ Cancel order</option>}
                        </select>
                      </td>
                      <td className="text-right font-semibold">{formatINR(computeBill(linesSubtotal(o.lines), state.settings.gstRate).total)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <TableModal table={openTable} state={state} can={can} onClose={() => setOpenTable(null)} />
    </div>
  );
}

function Kpi({ label, value, alert }: { label: string; value: React.ReactNode; alert?: boolean }) {
  return (
    <div className={cn("card p-4", alert && "bg-red-50 ring-red-300")}>
      <p className="text-xs font-semibold uppercase tracking-wide text-charcoal-400">{label}</p>
      <p className={cn("mt-1 font-display text-2xl font-extrabold", alert ? "text-red-700" : "text-emerald-900")}>{value}</p>
    </div>
  );
}

function TableModal({ table, state, can, onClose }: { table: TableDef | null; state: AppState; can: LiveCan; onClose: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (!table) return null;
  const ses = activeSession(state, table.id);
  const orders = ses ? sessionOrders(state, ses.id) : [];
  const lines = aggregateLines(orders);
  const bill = computeBill(linesSubtotal(lines), state.settings.gstRate);
  const st = tableStatus(ses);

  const pay = async (mode: PaymentMode) => {
    if (!ses) return;
    setBusy(true);
    await markSessionPaid(ses.id, mode, bill.total);
    setBusy(false);
    toast("success", `${table.id} marked paid`, `${formatINR(bill.total)} · ${MODE_LABEL[mode]}`);
  };
  const close = async () => {
    if (!ses) return;
    if (ses.paymentStatus !== "paid" && orders.length > 0 && !window.confirm(`${table.id} has an unpaid bill of ${formatINR(bill.total)}. Close anyway?`)) return;
    setBusy(true);
    await closeSession(ses.id);
    setBusy(false);
    toast("success", `${table.id} is now free`);
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      sheet={false}
      title={
        <span className="flex items-center gap-3">
          {table.label}
          <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold ring-1", STATUS_UI[st].cls)}>{STATUS_UI[st].label}</span>
        </span>
      }
      footer={
        ses && (
          <div className="flex flex-wrap items-center gap-2">
            {ses.paymentStatus !== "paid" && !can.collectPayments ? (
              <span className="mr-auto text-xs text-charcoal-400">Payment collection is done by the manager/owner.</span>
            ) : ses.paymentStatus !== "paid" ? (
              <>
                <span className="mr-auto text-sm font-semibold text-charcoal-600">Mark paid:</span>
                <button className="btn-primary" disabled={busy || !orders.length} onClick={() => pay("online")}>
                  <Smartphone className="h-4 w-4" /> UPI
                </button>
                <button className="btn-primary" disabled={busy || !orders.length} onClick={() => pay("cash")}>
                  <Banknote className="h-4 w-4" /> Cash
                </button>
                <button className="btn-primary" disabled={busy || !orders.length} onClick={() => pay("counter")}>
                  <Store className="h-4 w-4" /> Counter
                </button>
              </>
            ) : (
              <span className="mr-auto flex items-center gap-2 text-sm font-semibold text-emerald-800">
                <CheckCircle2 className="h-4 w-4" /> Paid {formatINR(ses.amountPaid ?? bill.total)} via {ses.paymentMode ? MODE_LABEL[ses.paymentMode] : "—"}
                {ses.paidAt ? ` at ${formatTime(ses.paidAt)}` : ""}
              </span>
            )}
            <button className={ses.paymentStatus === "paid" ? "btn-gold" : "btn-ghost"} disabled={busy || !can.closeTables} onClick={close}>
              <DoorClosed className="h-4 w-4" /> Close table
            </button>
          </div>
        )
      }
    >
      {!ses ? (
        <div className="py-8 text-center text-charcoal-400">
          <p>This {table.kind === "majlis" ? "Majlis" : "table"} is free.</p>
          <Link href={`/menu?table=${table.id}`} target="_blank" className="btn-ghost mt-4 inline-flex">
            Open customer menu for {table.id} <ExternalLink className="h-4 w-4" />
          </Link>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          <div>
            <h3 className="label">Orders ({orders.length})</h3>
            <div className="space-y-3">
              {orders.map((o) => (
                <div key={o.id} className="rounded-xl bg-charcoal-50 p-3">
                  <div className="mb-2 flex justify-between text-xs">
                    <b className="font-mono">{o.id}</b>
                    <span className="flex items-center gap-1 text-charcoal-600">
                      <Clock className="h-3 w-3" /> {formatTime(o.createdAt)}
                    </span>
                  </div>
                  <ProgressTracker status={o.status} compact />
                  <ul className="mt-2 text-xs text-charcoal-700">
                    {o.lines.map((l) => (
                      <li key={l.lineId}>
                        {l.qty} × {lineLabel(l)}
                        {l.note ? <span className="text-gold-700"> — {l.note}</span> : null}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              {orders.length === 0 && <p className="text-sm text-charcoal-400">No orders yet.</p>}
            </div>
          </div>
          <div>
            <h3 className="label">Bill</h3>
            <div className="rounded-xl ring-1 ring-charcoal-100">
              <ul className="divide-y divide-charcoal-100 text-sm">
                {lines.map((l) => (
                  <li key={`${l.itemId}-${l.variantId}`} className="flex justify-between gap-2 px-3 py-2">
                    <span>
                      {l.qty} × {lineLabel(l)}
                    </span>
                    <span className="font-medium">{formatINR(l.qty * l.unitPrice)}</span>
                  </li>
                ))}
              </ul>
              <div className="space-y-1 border-t border-charcoal-200 p-3 text-sm">
                <div className="flex justify-between text-charcoal-600">
                  <span>Subtotal</span>
                  <span>{formatINR(bill.subtotal)}</span>
                </div>
                <div className="flex justify-between text-charcoal-600">
                  <span>GST {state.settings.gstRate}% (CGST + SGST)</span>
                  <span>{formatINR(bill.gst)}</span>
                </div>
                <div className="flex justify-between text-base font-extrabold text-emerald-900">
                  <span>Grand Total</span>
                  <span>{formatINR(bill.total)}</span>
                </div>
              </div>
            </div>
            <dl className="mt-3 space-y-1 text-xs text-charcoal-600">
              <div className="flex justify-between">
                <dt>Session opened</dt>
                <dd>{formatTime(ses.openedAt)}</dd>
              </div>
              <div className="flex justify-between">
                <dt>Payment mode</dt>
                <dd>{ses.paymentMode ? MODE_LABEL[ses.paymentMode] : "Not chosen yet"}</dd>
              </div>
              {ses.paymentClaimedAt && (
                <div className="flex justify-between font-semibold text-fuchsia-700">
                  <dt>UPI claimed</dt>
                  <dd>
                    {formatTime(ses.paymentClaimedAt)}
                    {ses.paymentRef ? ` · UTR ${ses.paymentRef}` : ""}
                  </dd>
                </div>
              )}
            </dl>
          </div>
        </div>
      )}
    </Modal>
  );
}
