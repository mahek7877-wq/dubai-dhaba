"use client";

import { useEffect, useState } from "react";
import { MessageCircle, RotateCcw, Save, Send } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { QRImage } from "@/components/ui/QRImage";
import { publicBase } from "@/lib/site";
import { resetDemoData, updateSettings } from "@/lib/actions";
import { postWhatsApp } from "@/lib/notify";
import type { AppState, Settings } from "@/lib/types";
import { waLink } from "@/lib/utils";

export function SettingsPanel({ state }: { state: AppState }) {
  const toast = useToast();
  const origin = publicBase(state.settings.publicBaseUrl);
  const [s, setS] = useState<Settings>(state.settings);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (!dirty) setS(state.settings);
  }, [state.settings, dirty]);

  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => {
    setS((x) => ({ ...x, [k]: v }));
    setDirty(true);
  };

  const save = async () => {
    const owner = s.ownerWhatsapp.replace(/\D/g, "");
    if (owner && owner.length < 11) return toast("error", "Enter WhatsApp number with country code", "e.g. 919850750188");
    if (s.googleReviewUrl && !/^https?:\/\//.test(s.googleReviewUrl)) return toast("error", "Google Review URL must start with https://");
    if (!/^[\w.\-]{2,}@[a-zA-Z]{2,}$/.test(s.upiId)) return toast("error", "Invalid UPI ID", "Format: name@bank");
    await updateSettings({ ...s, ownerWhatsapp: owner, gstRate: Number(s.gstRate) || 0 });
    setDirty(false);
    toast("success", "Settings saved", "Customer screens updated instantly.");
  };

  const testApi = async () => {
    const res = await postWhatsApp("test", `✅ Test message from ${s.restaurantName} dashboard (${new Date().toLocaleString("en-IN")})`, s.ownerWhatsapp);
    if (res.sent) toast("success", "Test message sent", res.provider);
    else if (res.reason === "not_configured") toast("info", "API not configured", "Set WHATSAPP_PROVIDER and keys in .env (see README).");
    else toast("error", "WhatsApp API error", res.reason);
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Restaurant & GST">
          <Field label="Restaurant name">
            <input className="input" value={s.restaurantName} onChange={(e) => set("restaurantName", e.target.value)} />
          </Field>
          <Field label="Address (printed on bill)">
            <input className="input" value={s.address} onChange={(e) => set("address", e.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="GSTIN">
              <input className="input uppercase" maxLength={15} value={s.gstin} onChange={(e) => set("gstin", e.target.value.toUpperCase())} />
            </Field>
            <Field label="GST rate (%)">
              <input className="input" type="number" min={0} max={28} step={0.5} value={s.gstRate} onChange={(e) => set("gstRate", Number(e.target.value))} />
            </Field>
          </div>
          <Field label="Phone">
            <input className="input" value={s.phone} onChange={(e) => set("phone", e.target.value)} />
          </Field>
        </Card>

        <Card title="Opening hours">
          <Toggle label="Open 24 hours, all 7 days" checked={s.open24Hours} onChange={(v) => set("open24Hours", v)} />
          {!s.open24Hours && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Opens at">
                <input className="input" type="time" value={s.openTime} onChange={(e) => set("openTime", e.target.value)} />
              </Field>
              <Field label="Closes at">
                <input className="input" type="time" value={s.closeTime} onChange={(e) => set("closeTime", e.target.value)} />
              </Field>
            </div>
          )}
          <p className="text-xs text-charcoal-400">Shown on the website and sent to Google. Keep it the same as your Google Business Profile.</p>
        </Card>

        <Card title="Guest Wi-Fi">
          <Field label="Network name (SSID)">
            <input className="input" value={s.wifiSsid} onChange={(e) => set("wifiSsid", e.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Password">
              <input className="input" value={s.wifiPassword} onChange={(e) => set("wifiPassword", e.target.value)} />
            </Field>
            <Field label="Security">
              <select className="input" value={s.wifiSecurity} onChange={(e) => set("wifiSecurity", e.target.value as Settings["wifiSecurity"])}>
                <option value="WPA">WPA/WPA2</option>
                <option value="WEP">WEP</option>
                <option value="nopass">Open (no password)</option>
              </select>
            </Field>
          </div>
        </Card>

        <Card title="Payments">
          <div className="grid grid-cols-2 gap-3">
            <Field label="UPI ID (VPA)">
              <input className="input" value={s.upiId} onChange={(e) => set("upiId", e.target.value.trim())} />
            </Field>
            <Field label="UPI payee name">
              <input className="input" value={s.upiPayeeName} onChange={(e) => set("upiPayeeName", e.target.value)} />
            </Field>
          </div>
          <Field label="Razorpay Key ID (optional — enables card/netbanking button)">
            <input className="input font-mono" placeholder="rzp_live_xxxxxxxxxxxx" value={s.razorpayKeyId} onChange={(e) => set("razorpayKeyId", e.target.value.trim())} />
          </Field>
          <p className="text-xs text-charcoal-400">Only the public Key ID goes here. Never paste your Razorpay Key Secret in the browser.</p>
        </Card>

        <Card title="Reviews">
          <Field label="Google Review URL">
            <input className="input" value={s.googleReviewUrl} onChange={(e) => set("googleReviewUrl", e.target.value.trim())} />
          </Field>
          <p className="text-xs text-charcoal-400">
            Find it in Google Business Profile → &ldquo;Ask for reviews&rdquo; → copy link (looks like https://g.page/r/…/review).
          </p>
        </Card>

        <Card title="WhatsApp">
          <Field label="Owner WhatsApp number (with country code)">
            <input className="input" inputMode="numeric" placeholder="919850750188" value={s.ownerWhatsapp} onChange={(e) => set("ownerWhatsapp", e.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Closing time (daily report)">
              <input className="input" type="time" value={s.closingTime} onChange={(e) => set("closingTime", e.target.value)} />
            </Field>
          </div>
          <Toggle label="Send WhatsApp alert for every new order (API)" checked={s.autoSendOrderAlerts} onChange={(v) => set("autoSendOrderAlerts", v)} />
          <Toggle label="Send Daily Sales Report at closing time" checked={s.autoSendDailyReport} onChange={(v) => set("autoSendDailyReport", v)} />
          <div className="flex flex-wrap gap-2 pt-1">
            <button className="btn-ghost" onClick={testApi}>
              <Send className="h-4 w-4" /> Test API message
            </button>
            <a className="btn bg-[#25D366] text-white" target="_blank" rel="noopener noreferrer" href={waLink(s.ownerWhatsapp, `✅ Test from ${s.restaurantName} dashboard`)}>
              <MessageCircle className="h-4 w-4" /> Test wa.me link
            </a>
          </div>
        </Card>

        <Card title="Online orders & table booking">
          <div className="rounded-xl bg-emerald-50 p-3 text-xs text-emerald-900">
            Share this link on Instagram, Google Business & WhatsApp:
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <code className="rounded bg-white px-2 py-1 font-mono text-[11px]">{origin}/order</code>
              <a className="font-bold underline" href="/order" target="_blank" rel="noreferrer">
                Open
              </a>
              <a className="font-bold underline" href="/order?tab=book" target="_blank" rel="noreferrer">
                Booking link
              </a>
            </div>
            {origin && (
              <div className="mt-2 w-fit rounded-lg bg-white p-1.5">
                <QRImage value={`${origin}/order`} size={110} alt="Online order QR" />
              </div>
            )}
          </div>
          <Toggle label="Accept delivery orders" checked={s.deliveryEnabled} onChange={(v) => set("deliveryEnabled", v)} />
          <Toggle label="Accept takeaway orders" checked={s.takeawayEnabled} onChange={(v) => set("takeawayEnabled", v)} />
          <div className="grid grid-cols-3 gap-3">
            <Field label="Delivery fee ₹">
              <input className="input" type="number" min={0} value={s.deliveryFee} onChange={(e) => set("deliveryFee", Number(e.target.value))} />
            </Field>
            <Field label="Free above ₹ (0 = never)">
              <input className="input" type="number" min={0} value={s.freeDeliveryAbove} onChange={(e) => set("freeDeliveryAbove", Number(e.target.value))} />
            </Field>
            <Field label="Min. delivery order ₹">
              <input className="input" type="number" min={0} value={s.minDeliveryOrder} onChange={(e) => set("minDeliveryOrder", Number(e.target.value))} />
            </Field>
          </div>
          <Field label="Delivery area (shown to customers)">
            <input className="input" value={s.deliveryAreaNote} onChange={(e) => set("deliveryAreaNote", e.target.value)} />
          </Field>
          <Toggle label="Accept online table bookings" checked={s.bookingEnabled} onChange={(v) => set("bookingEnabled", v)} />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Field label="First booking time">
              <input className="input" type="time" value={s.bookingOpenTime} onChange={(e) => set("bookingOpenTime", e.target.value)} />
            </Field>
            <Field label="Last booking time">
              <input className="input" type="time" value={s.bookingLastTime} onChange={(e) => set("bookingLastTime", e.target.value)} />
            </Field>
            <Field label="Slot every (min)">
              <select className="input" value={s.bookingSlotMinutes} onChange={(e) => set("bookingSlotMinutes", Number(e.target.value))}>
                {[15, 30, 45, 60].map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Max guests per booking">
              <input className="input" type="number" min={1} value={s.bookingMaxGuests} onChange={(e) => set("bookingMaxGuests", Number(e.target.value))} />
            </Field>
            <Field label="Book up to (days ahead)">
              <input className="input" type="number" min={1} max={180} value={s.bookingAdvanceDays} onChange={(e) => set("bookingAdvanceDays", Number(e.target.value))} />
            </Field>
          </div>
        </Card>

        <Card title="Inventory">
          <Toggle
            label="Auto deduct stock on every order & show dishes as Sold out when ingredients run out"
            checked={s.autoStockFromInventory}
            onChange={(v) => set("autoStockFromInventory", v)}
          />
          <p className="text-xs text-charcoal-400">Only dishes with a recipe are affected. Dishes without a recipe work as before.</p>
        </Card>

        <Card title="Demo data">
          <p className="text-sm text-charcoal-600">Clear orders, sessions, waiter calls and feedback — e.g. before going live.</p>
          <div className="flex flex-wrap gap-2">
            <button
              className="btn-ghost"
              onClick={async () => {
                if (!window.confirm("Clear all orders, sessions, calls and feedback? Menu and settings are kept.")) return;
                await resetDemoData(true);
                toast("success", "Orders & sessions cleared");
              }}
            >
              <RotateCcw className="h-4 w-4" /> Clear orders (keep menu)
            </button>
            <button
              className="btn-danger"
              onClick={async () => {
                if (!window.confirm("Factory reset: restore the original menu and settings and delete ALL data?")) return;
                await resetDemoData(false);
                setDirty(false);
                toast("success", "Factory reset complete");
              }}
            >
              Factory reset
            </button>
          </div>
        </Card>
      </div>

      <div className="sticky bottom-3 z-10 flex justify-end">
        <button className="btn-primary px-6 py-3 shadow-xl" onClick={save} disabled={!dirty}>
          <Save className="h-4 w-4" /> {dirty ? "Save settings" : "All changes saved"}
        </button>
      </div>
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="card space-y-3 p-4">
      <h3 className="font-display text-lg font-bold text-emerald-900">{title}</h3>
      {children}
    </section>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="label">{label}</label>
      {children}
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 text-sm">
      <input type="checkbox" className="h-4 w-4 accent-emerald-800" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}
