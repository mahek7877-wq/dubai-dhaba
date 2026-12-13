"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, Banknote, CheckCircle2, CreditCard, Hourglass, Smartphone, Store } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { QRImage } from "@/components/ui/QRImage";
import { useToast } from "@/components/ui/Toast";
import { claimUpiPayment, confirmOnlinePayment, requestBill } from "@/lib/actions";
import type { Order, PaymentMode, Settings, TableSession } from "@/lib/types";
import { aggregateLines, buildUpiUri, cn, computeBill, formatINR, formatTime, lineLabel, linesSubtotal } from "@/lib/utils";
import { VegMark } from "./MenuBits";
import { ReviewButton } from "./Sheets";

type Step = "bill" | "choose" | "online" | "cash" | "counter";

declare global {
  interface Window {
    Razorpay?: new (opts: Record<string, unknown>) => { open: () => void; on: (ev: string, cb: (r: unknown) => void) => void };
  }
}

function loadRazorpay(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });
}

export function BillSheet({
  open,
  onClose,
  session,
  orders,
  settings,
  onRate,
}: {
  open: boolean;
  onClose: () => void;
  session?: TableSession;
  orders: Order[];
  settings: Settings;
  onRate: () => void;
}) {
  const toast = useToast();
  const [step, setStep] = useState<Step>("bill");
  const [utr, setUtr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) setStep(session?.paymentStatus === "requested" && session.paymentMode ? session.paymentMode : "bill");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const lines = aggregateLines(orders);
  const bill = computeBill(linesSubtotal(lines), settings.gstRate);
  const paid = session?.paymentStatus === "paid";
  const tableId = session?.tableId ?? "";

  const choose = async (mode: PaymentMode) => {
    if (!session) return;
    setBusy(true);
    try {
      await requestBill(session.tableId, mode);
      setStep(mode);
    } catch (e) {
      toast("error", "Couldn't request bill", e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const payRazorpay = async () => {
    if (!session) return;
    setBusy(true);
    const ok = await loadRazorpay();
    setBusy(false);
    if (!ok || !window.Razorpay) {
      toast("error", "Payment gateway unavailable", "Please use the UPI QR instead.");
      return;
    }
    const rzp = new window.Razorpay({
      key: settings.razorpayKeyId,
      amount: Math.round(bill.total * 100),
      currency: "INR",
      name: settings.restaurantName,
      description: `Table ${session.tableId} bill`,
      notes: { table: session.tableId, session: session.id },
      theme: { color: "#073B2C" },
      handler: async (resp: { razorpay_payment_id: string }) => {
        await confirmOnlinePayment(session.tableId, bill.total, resp.razorpay_payment_id);
        toast("success", "Payment successful", `Ref ${resp.razorpay_payment_id}`);
      },
    });
    rzp.on("payment.failed", () => toast("error", "Payment failed", "No money was deducted. Please try again or use UPI."));
    rzp.open();
  };

  const claim = async () => {
    if (!session) return;
    setBusy(true);
    try {
      await claimUpiPayment(session.tableId, utr);
      toast("success", "Thanks! We're verifying your payment", "Staff will confirm in a moment.");
    } finally {
      setBusy(false);
    }
  };

  const upiUri = buildUpiUri({
    upiId: settings.upiId,
    payee: settings.upiPayeeName,
    amount: bill.total,
    note: `Dubai Dhaba ${tableId}`,
    ref: session ? `${session.tableId}-${session.id.slice(-6)}` : undefined,
  });

  const title =
    step === "bill" ? "Your Bill" : step === "choose" ? "How would you like to pay?" : step === "online" ? "Pay Online" : step === "cash" ? "Cash at Table" : "Pay at Counter";

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        <span className="flex items-center gap-2">
          {step !== "bill" && !paid && (
            <button onClick={() => setStep(step === "choose" ? "bill" : "choose")} className="-ml-1 rounded-full p-1 hover:bg-charcoal-100" aria-label="Back">
              <ArrowLeft className="h-5 w-5" />
            </button>
          )}
          {title}
        </span>
      }
      footer={
        step === "bill" &&
        orders.length > 0 &&
        !paid && (
          <button className="btn-gold w-full py-3.5 text-base" onClick={() => setStep("choose")}>
            Request Bill / Pay Now · {formatINR(bill.total)}
          </button>
        )
      }
    >
      {paid && (
        <div className="mb-4 rounded-2xl bg-emerald-800 p-4 text-center text-white">
          <CheckCircle2 className="mx-auto mb-1 h-8 w-8 text-gold-300" />
          <p className="font-bold">Payment received — thank you!</p>
          <p className="text-sm text-white/70">
            {formatINR(session?.amountPaid ?? bill.total)} via {session?.paymentMode === "online" ? "UPI/Online" : session?.paymentMode === "cash" ? "Cash" : "Counter"}
            {session?.paidAt ? ` at ${formatTime(session.paidAt)}` : ""}
          </p>
          <div className="mt-3 grid gap-2">
            <button className="btn bg-white/10 text-white ring-1 ring-white/20" onClick={onRate}>
              Rate your experience
            </button>
            <ReviewButton url={settings.googleReviewUrl} />
          </div>
        </div>
      )}

      {step === "bill" && (
        <div>
          <div className="mb-3 text-center">
            <p className="font-display text-xl font-extrabold text-emerald-900">{settings.restaurantName}</p>
            <p className="text-[11px] text-charcoal-400">{settings.address}</p>
            <p className="text-[11px] text-charcoal-400">GSTIN: {settings.gstin}</p>
            <p className="mt-1 text-xs font-semibold text-charcoal-600">
              Table {tableId} · {orders.length} order{orders.length === 1 ? "" : "s"}
            </p>
          </div>
          {lines.length === 0 ? (
            <p className="py-8 text-center text-charcoal-400">No items ordered yet.</p>
          ) : (
            <>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-y border-charcoal-200 text-left text-[11px] uppercase tracking-wide text-charcoal-400">
                    <th className="py-1.5 font-semibold">Item</th>
                    <th className="py-1.5 text-center font-semibold">Qty</th>
                    <th className="py-1.5 text-right font-semibold">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((l) => (
                    <tr key={`${l.itemId}-${l.variantId}-${l.unitPrice}`} className="border-b border-dashed border-charcoal-100 align-top">
                      <td className="py-2 pr-2">
                        <div className="flex gap-2">
                          <VegMark veg={l.isVeg} />
                          <div>
                            <p className="font-medium leading-snug">{lineLabel(l)}</p>
                            <p className="text-[11px] text-charcoal-400">@ {formatINR(l.unitPrice)}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-2 text-center">{l.qty}</td>
                      <td className="py-2 text-right font-medium">{formatINR(l.qty * l.unitPrice)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="mt-3 space-y-1 text-sm">
                <BRow k="Subtotal" v={formatINR(bill.subtotal)} />
                <BRow k={`CGST @ ${settings.gstRate / 2}%`} v={formatINR(bill.cgst)} />
                <BRow k={`SGST @ ${settings.gstRate / 2}%`} v={formatINR(bill.sgst)} />
                {bill.roundOff !== 0 && <BRow k="Round off" v={formatINR(bill.roundOff)} />}
                <div className="mt-2 flex justify-between border-t-2 border-emerald-900 pt-2 text-lg font-extrabold text-emerald-900">
                  <span>Grand Total</span>
                  <span>{formatINR(bill.total)}</span>
                </div>
              </div>
              {session?.paymentStatus === "requested" && !paid && (
                <p className="mt-3 flex items-center gap-2 rounded-xl bg-gold-50 p-3 text-xs text-gold-700">
                  <Hourglass className="h-4 w-4" />
                  Bill requested ({session.paymentMode === "online" ? "Online" : session.paymentMode === "cash" ? "Cash at table" : "At counter"}).
                </p>
              )}
            </>
          )}
        </div>
      )}

      {step === "choose" && (
        <div className="space-y-3">
          <p className="text-center text-sm text-charcoal-600">
            Amount payable: <b className="text-emerald-900">{formatINR(bill.total)}</b>
          </p>
          <PayOption icon={Smartphone} title="Pay Online (UPI / Cards)" desc="GPay, PhonePe, Paytm, any UPI app or card" onClick={() => choose("online")} disabled={busy} accent />
          <PayOption icon={Banknote} title="Cash at Table" desc="We'll bring the bill & change to your table" onClick={() => choose("cash")} disabled={busy} />
          <PayOption icon={Store} title="Pay at Counter" desc="Settle at the billing counter on your way out" onClick={() => choose("counter")} disabled={busy} />
        </div>
      )}

      {step === "online" && !paid && (
        <div className="space-y-4 text-center">
          <p className="text-sm text-charcoal-600">Scan with any UPI app to pay</p>
          <div className="mx-auto w-fit rounded-3xl bg-white p-3 ring-2 ring-gold-400">
            <QRImage value={upiUri} size={210} alt="UPI payment QR" />
          </div>
          <div>
            <p className="font-display text-3xl font-extrabold text-emerald-900">{formatINR(bill.total)}</p>
            <p className="text-xs text-charcoal-400">to {settings.upiId}</p>
          </div>
          <a href={upiUri} className="btn-primary w-full py-3 sm:hidden">
            <Smartphone className="h-4 w-4" /> Open UPI App
          </a>
          {settings.razorpayKeyId && (
            <button className="btn-ghost w-full py-3" onClick={payRazorpay} disabled={busy}>
              <CreditCard className="h-4 w-4" /> Pay by Card / Netbanking (Razorpay)
            </button>
          )}
          {session?.paymentClaimedAt ? (
            <p className="flex items-center justify-center gap-2 rounded-xl bg-gold-50 p-3 text-sm text-gold-700">
              <Hourglass className="h-4 w-4" /> Verifying your payment with staff…
            </p>
          ) : (
            <div className="space-y-2 rounded-2xl bg-charcoal-50 p-3 text-left">
              <label className="label" htmlFor="utr">
                UPI reference / UTR (optional)
              </label>
              <input id="utr" className="input" inputMode="numeric" maxLength={22} placeholder="12-digit UTR" value={utr} onChange={(e) => setUtr(e.target.value.replace(/[^0-9A-Za-z]/g, ""))} />
              <button className="btn-gold w-full" onClick={claim} disabled={busy}>
                I have completed the payment
              </button>
            </div>
          )}
        </div>
      )}

      {step === "cash" && !paid && (
        <Waiting icon={Banknote} title="Our staff is on the way" body={`We've alerted the team to bring your bill of ${formatINR(bill.total)} to Table ${tableId}.`} />
      )}
      {step === "counter" && !paid && (
        <Waiting icon={Store} title="Please pay at the counter" body={`Mention Table ${tableId} at the billing counter. Amount: ${formatINR(bill.total)}.`} />
      )}
    </Modal>
  );
}

function BRow({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between text-charcoal-600">
      <span>{k}</span>
      <span>{v}</span>
    </div>
  );
}

function PayOption({
  icon: Icon,
  title,
  desc,
  onClick,
  disabled,
  accent,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  desc: string;
  onClick: () => void;
  disabled?: boolean;
  accent?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "flex w-full items-center gap-4 rounded-2xl p-4 text-left ring-1 transition active:scale-[.99] disabled:opacity-60",
        accent ? "bg-emerald-900 text-white ring-emerald-900" : "bg-white ring-charcoal-200 hover:ring-emerald-700",
      )}
    >
      <span className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-xl", accent ? "bg-gold-400 text-emerald-950" : "bg-emerald-50 text-emerald-800")}>
        <Icon className="h-6 w-6" />
      </span>
      <span>
        <span className="block font-bold">{title}</span>
        <span className={cn("block text-xs", accent ? "text-white/70" : "text-charcoal-400")}>{desc}</span>
      </span>
    </button>
  );
}

function Waiting({ icon: Icon, title, body }: { icon: React.ComponentType<{ className?: string }>; title: string; body: string }) {
  return (
    <div className="space-y-3 py-6 text-center">
      <div className="mx-auto flex h-16 w-16 animate-pulseRing items-center justify-center rounded-full bg-gold-400 text-emerald-950">
        <Icon className="h-8 w-8" />
      </div>
      <p className="font-display text-xl font-bold text-emerald-900">{title}</p>
      <p className="text-sm text-charcoal-600">{body}</p>
      <p className="text-xs text-charcoal-400">This screen updates automatically once payment is confirmed.</p>
    </div>
  );
}
