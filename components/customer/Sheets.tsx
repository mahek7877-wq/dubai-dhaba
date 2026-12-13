"use client";

import { useState } from "react";
import { Check, Copy, Droplets, HelpCircle, Minus, Plus, Send, Sparkles, Star, Trash2, UtensilsCrossed, Wifi } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { QRImage } from "@/components/ui/QRImage";
import { useToast } from "@/components/ui/Toast";
import { callWaiter, submitFeedback } from "@/lib/actions";
import type { CartLine, Settings, WaiterRequestType } from "@/lib/types";
import { buildWifiUri, cn, computeBill, formatINR, lineLabel, linesSubtotal } from "@/lib/utils";
import { VegMark } from "./MenuBits";

// ------------------------------------------------------------------ Cart
export function CartSheet({
  open,
  onClose,
  lines,
  setLines,
  gstRate,
  onPlace,
  placing,
  tableLabel,
  hasActiveSession,
}: {
  open: boolean;
  onClose: () => void;
  lines: CartLine[];
  setLines: (fn: (l: CartLine[]) => CartLine[]) => void;
  gstRate: number;
  onPlace: () => void;
  placing: boolean;
  tableLabel: string;
  hasActiveSession: boolean;
}) {
  const bill = computeBill(linesSubtotal(lines), gstRate);
  const change = (id: string, d: number) =>
    setLines((ls) => ls.map((l) => (l.lineId === id ? { ...l, qty: Math.max(0, Math.min(20, l.qty + d)) } : l)).filter((l) => l.qty > 0));

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Your Cart · ${tableLabel}`}
      footer={
        lines.length > 0 && (
          <div className="space-y-3">
            <div className="space-y-1 text-sm">
              <Row k="Item total" v={formatINR(bill.subtotal)} />
              <Row k={`GST (${gstRate}%)`} v={formatINR(bill.gst)} />
              <Row k="To pay" v={formatINR(bill.total)} bold />
            </div>
            <button className="btn-primary w-full py-3.5 text-base" disabled={placing} onClick={onPlace}>
              <Send className="h-4 w-4" />
              {placing ? "Placing order…" : hasActiveSession ? "Add to my table's order" : "Place Order"}
            </button>
            <p className="text-center text-[11px] text-charcoal-400">Pay at the end · No login needed</p>
          </div>
        )
      }
    >
      {lines.length === 0 ? (
        <div className="py-10 text-center text-charcoal-400">
          <UtensilsCrossed className="mx-auto mb-3 h-10 w-10" />
          Your cart is empty. Add something delicious!
        </div>
      ) : (
        <ul className="divide-y divide-charcoal-100">
          {lines.map((l) => (
            <li key={l.lineId} className="py-3">
              <div className="flex items-start gap-3">
                <VegMark veg={l.isVeg} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold leading-snug">{lineLabel(l)}</p>
                  <p className="text-xs text-charcoal-400">
                    {formatINR(l.unitPrice)} each{l.spice ? ` · 🌶 ${l.spice}` : ""}
                  </p>
                  <input
                    className="mt-1.5 w-full rounded-lg border border-dashed border-charcoal-200 bg-charcoal-50 px-2 py-1 text-xs outline-none focus:border-emerald-700"
                    placeholder="Add cooking note…"
                    maxLength={160}
                    value={l.note ?? ""}
                    onChange={(e) => setLines((ls) => ls.map((x) => (x.lineId === l.lineId ? { ...x, note: e.target.value } : x)))}
                  />
                </div>
                <div className="flex flex-col items-end gap-1.5">
                  <div className="flex items-center rounded-lg bg-emerald-50 ring-1 ring-emerald-700/30">
                    <button className="p-1.5 text-emerald-800" onClick={() => change(l.lineId, -1)} aria-label="Decrease">
                      {l.qty === 1 ? <Trash2 className="h-3.5 w-3.5" /> : <Minus className="h-3.5 w-3.5" />}
                    </button>
                    <span className="w-5 text-center text-sm font-bold text-emerald-900">{l.qty}</span>
                    <button className="p-1.5 text-emerald-800" onClick={() => change(l.lineId, 1)} aria-label="Increase">
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <span className="text-sm font-semibold">{formatINR(l.unitPrice * l.qty)}</span>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

function Row({ k, v, bold }: { k: string; v: string; bold?: boolean }) {
  return (
    <div className={cn("flex justify-between", bold ? "text-base font-bold text-emerald-900" : "text-charcoal-600")}>
      <span>{k}</span>
      <span>{v}</span>
    </div>
  );
}

// ------------------------------------------------------------------ Call waiter
const WAITER_OPTIONS: { type: WaiterRequestType; icon: React.ComponentType<{ className?: string }>; hint: string }[] = [
  { type: "Need Water", icon: Droplets, hint: "Mineral / regular water" },
  { type: "Cutlery", icon: UtensilsCrossed, hint: "Spoons, plates, tissues" },
  { type: "Clean Table", icon: Sparkles, hint: "Clear plates & wipe" },
  { type: "Need Help", icon: HelpCircle, hint: "Anything else" },
];

export function WaiterSheet({ open, onClose, tableId }: { open: boolean; onClose: () => void; tableId: string }) {
  const toast = useToast();
  const [sent, setSent] = useState<WaiterRequestType | null>(null);
  const send = async (type: WaiterRequestType) => {
    try {
      await callWaiter(tableId, type);
      setSent(type);
      toast("success", "Request sent!", `A team member is coming to ${tableId}.`);
      setTimeout(() => {
        setSent(null);
        onClose();
      }, 1100);
    } catch (e) {
      toast("error", "Couldn't send request", e instanceof Error ? e.message : undefined);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="Call Waiter" size="sm">
      <div className="grid grid-cols-2 gap-3">
        {WAITER_OPTIONS.map(({ type, icon: Icon, hint }) => (
          <button
            key={type}
            onClick={() => send(type)}
            className={cn(
              "flex flex-col items-center gap-2 rounded-2xl p-4 text-center ring-1 transition active:scale-95",
              sent === type ? "bg-emerald-800 text-white ring-emerald-800" : "bg-white ring-charcoal-200 hover:ring-emerald-700",
            )}
          >
            {sent === type ? <Check className="h-7 w-7" /> : <Icon className="h-7 w-7 text-emerald-800" />}
            <span className="text-sm font-bold">{type}</span>
            <span className={cn("text-[11px]", sent === type ? "text-white/70" : "text-charcoal-400")}>{hint}</span>
          </button>
        ))}
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ Wi-Fi
export function WifiSheet({ open, onClose, settings }: { open: boolean; onClose: () => void; settings: Settings }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(settings.wifiPassword);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = settings.wifiPassword;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };
  return (
    <Modal open={open} onClose={onClose} title="Free Wi-Fi" size="sm">
      <div className="space-y-4 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50">
          <Wifi className="h-6 w-6 text-emerald-800" />
        </div>
        <div className="rounded-2xl bg-charcoal-50 p-4 text-left">
          <p className="label">Network</p>
          <p className="mb-3 font-mono text-lg font-bold">{settings.wifiSsid}</p>
          <p className="label">Password</p>
          <div className="flex items-center justify-between gap-2">
            <p className="font-mono text-lg font-bold">{settings.wifiSecurity === "nopass" ? "— (open network)" : settings.wifiPassword}</p>
            {settings.wifiSecurity !== "nopass" && (
              <button onClick={copy} className={cn("btn px-3 py-2", copied ? "bg-emerald-800 text-white" : "bg-gold-400 text-emerald-950")}>
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copied ? "Copied" : "Copy Password"}
              </button>
            )}
          </div>
        </div>
        <div className="flex flex-col items-center">
          <QRImage value={buildWifiUri(settings.wifiSsid, settings.wifiPassword, settings.wifiSecurity)} size={180} alt="Wi-Fi QR code" />
          <p className="mt-2 text-xs text-charcoal-400">Scan with another phone&apos;s camera to join instantly</p>
        </div>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ Feedback
function Stars({ value, onChange, label }: { value: number; onChange: (n: number) => void; label: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-sm font-semibold text-charcoal-700">{label}</span>
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} onClick={() => onChange(n)} aria-label={`${n} star`} className="p-0.5">
            <Star className={cn("h-7 w-7 transition", n <= value ? "fill-gold-400 text-gold-400" : "text-charcoal-200")} />
          </button>
        ))}
      </div>
    </div>
  );
}

export function FeedbackSheet({
  open,
  onClose,
  tableId,
  sessionId,
  googleReviewUrl,
}: {
  open: boolean;
  onClose: () => void;
  tableId: string;
  sessionId?: string;
  googleReviewUrl: string;
}) {
  const toast = useToast();
  const [food, setFood] = useState(0);
  const [ambience, setAmbience] = useState(0);
  const [service, setService] = useState(0);
  const [comment, setComment] = useState("");
  const [done, setDone] = useState(false);
  const avg = (food + ambience + service) / 3;

  const submit = async () => {
    if (!food || !ambience || !service) {
      toast("info", "Please rate all three", "Food, Ambience and Service");
      return;
    }
    await submitFeedback({ tableId, sessionId, food, ambience, service, comment: comment.trim() || undefined });
    setDone(true);
  };

  const close = () => {
    onClose();
    setTimeout(() => {
      setDone(false);
      setFood(0);
      setAmbience(0);
      setService(0);
      setComment("");
    }, 300);
  };

  return (
    <Modal open={open} onClose={close} title={done ? "Shukran! 🙏" : "How was your meal?"} size="sm">
      {!done ? (
        <div className="space-y-4">
          <p className="text-sm text-charcoal-600">Your feedback helps Dubai Dhaba serve you better.</p>
          <div className="space-y-3 rounded-2xl bg-charcoal-50 p-4">
            <Stars label="Food" value={food} onChange={setFood} />
            <Stars label="Ambience" value={ambience} onChange={setAmbience} />
            <Stars label="Service" value={service} onChange={setService} />
          </div>
          <textarea className="input min-h-[80px] resize-none" maxLength={300} placeholder="Anything you'd like to tell us? (optional)" value={comment} onChange={(e) => setComment(e.target.value)} />
          <button className="btn-primary w-full py-3" onClick={submit}>
            Submit Feedback
          </button>
          <ReviewButton url={googleReviewUrl} subtle />
        </div>
      ) : (
        <div className="space-y-4 text-center">
          <div className="text-5xl">{avg >= 4 ? "🤩" : avg >= 3 ? "😊" : "🙏"}</div>
          <p className="text-sm text-charcoal-600">
            {avg >= 4
              ? "We're so glad you loved it! Would you share your experience on Google? It really helps a local restaurant like ours."
              : "Thank you for your honest feedback. Our manager will review it personally."}
          </p>
          <ReviewButton url={googleReviewUrl} subtle={avg < 4} />
          <button className="btn-ghost w-full" onClick={close}>
            Close
          </button>
        </div>
      )}
    </Modal>
  );
}

export function ReviewButton({ url, subtle = false }: { url: string; subtle?: boolean }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "btn w-full py-3",
        subtle ? "bg-white text-charcoal-800 ring-1 ring-charcoal-200" : "bg-gradient-to-r from-gold-400 to-gold-300 text-emerald-950 shadow-lg",
      )}
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
        <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.7v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z" />
        <path fill="#34A853" d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.9-3c-1.1.7-2.4 1.2-4 1.2-3.1 0-5.7-2.1-6.6-4.9h-4v3.1A12 12 0 0 0 12 24z" />
        <path fill="#FBBC05" d="M5.4 14.4a7.2 7.2 0 0 1 0-4.7V6.6h-4a12 12 0 0 0 0 10.8l4-3z" />
        <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.4 6.6l4 3.1C6.3 6.9 8.9 4.8 12 4.8z" />
      </svg>
      Review Dubai Dhaba on Google
    </a>
  );
}
