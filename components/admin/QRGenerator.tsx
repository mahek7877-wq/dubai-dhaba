"use client";

import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { Download, ExternalLink, Printer } from "lucide-react";
import { LogoMark } from "@/components/Logo";
import { QRImage } from "@/components/ui/QRImage";
import { useToast } from "@/components/ui/Toast";
import { updateSettings } from "@/lib/actions";
import { TABLES } from "@/lib/config";
import type { AppState, TableDef } from "@/lib/types";
import { cn } from "@/lib/utils";

export function QRGenerator({ state }: { state: AppState }) {
  const toast = useToast();
  const [origin, setOrigin] = useState("");
  const [base, setBase] = useState(state.settings.publicBaseUrl);
  const [filter, setFilter] = useState<"all" | "table" | "majlis">("all");
  const [selected, setSelected] = useState<Set<string>>(new Set(TABLES.map((t) => t.id)));

  useEffect(() => setOrigin(window.location.origin), []);
  const effectiveBase = (base.trim() || origin).replace(/\/+$/, "");
  const shown = useMemo(() => TABLES.filter((t) => filter === "all" || t.kind === filter), [filter]);
  const toPrint = shown.filter((t) => selected.has(t.id));
  const urlFor = (t: TableDef) => `${effectiveBase}/menu?table=${t.id}`;
  const isLocal = /localhost|127\.0\.0\.1/.test(effectiveBase);

  const download = async (t: TableDef) => {
    const url = await QRCode.toDataURL(urlFor(t), { width: 1024, margin: 2, color: { dark: "#04241B", light: "#FFFFFF" } });
    const a = document.createElement("a");
    a.href = url;
    a.download = `dubai-dhaba-${t.id}-qr.png`;
    a.click();
  };

  const saveBase = async () => {
    await updateSettings({ publicBaseUrl: base.trim().replace(/\/+$/, "") });
    toast("success", "QR base URL saved");
  };

  return (
    <div className="space-y-4">
      <div className="no-print card space-y-3 p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[260px] flex-1">
            <label className="label">Public website URL (used inside QR codes)</label>
            <input className="input" placeholder={origin || "https://order.dubaidhaba.in"} value={base} onChange={(e) => setBase(e.target.value)} />
          </div>
          <button className="btn-ghost" onClick={saveBase}>
            Save
          </button>
          <div className="flex overflow-hidden rounded-xl ring-1 ring-charcoal-200">
            {(["all", "table", "majlis"] as const).map((f) => (
              <button key={f} onClick={() => setFilter(f)} className={cn("px-3 py-2.5 text-xs font-bold capitalize", filter === f ? "bg-emerald-800 text-white" : "bg-white")}>
                {f === "all" ? "All" : f === "table" ? "Tables T1–T15" : "Majlis M1–M5"}
              </button>
            ))}
          </div>
          <button className="btn-gold" onClick={() => window.print()} disabled={!toPrint.length}>
            <Printer className="h-4 w-4" /> Print {toPrint.length} cards
          </button>
        </div>
        {isLocal && (
          <p className="rounded-xl bg-gold-50 p-2.5 text-xs text-gold-700">
            You&apos;re on <b>{effectiveBase}</b>. Phones can&apos;t open localhost — enter your live domain (or your computer&apos;s LAN IP like http://192.168.1.10:3000) before printing.
          </p>
        )}
        <div className="flex flex-wrap gap-2 text-xs">
          <button className="font-semibold text-emerald-800 hover:underline" onClick={() => setSelected(new Set(TABLES.map((t) => t.id)))}>
            Select all
          </button>
          <span className="text-charcoal-200">|</span>
          <button className="font-semibold text-emerald-800 hover:underline" onClick={() => setSelected(new Set())}>
            Clear
          </button>
          <span className="text-charcoal-400">— tick the cards to include in the print.</span>
        </div>
      </div>

      <div className="print-grid grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {shown.map((t) => {
          const on = selected.has(t.id);
          return (
            <div key={t.id} className={cn(!on && "no-print opacity-40")}>
              <div className="no-print mb-1.5 flex items-center gap-2 text-xs">
                <label className="flex items-center gap-1.5 font-semibold">
                  <input
                    type="checkbox"
                    className="accent-emerald-800"
                    checked={on}
                    onChange={() =>
                      setSelected((s) => {
                        const n = new Set(s);
                        if (n.has(t.id)) n.delete(t.id);
                        else n.add(t.id);
                        return n;
                      })
                    }
                  />
                  Print
                </label>
                <button className="ml-auto flex items-center gap-1 text-charcoal-600 hover:text-emerald-800" onClick={() => download(t)}>
                  <Download className="h-3.5 w-3.5" /> PNG
                </button>
                <a className="flex items-center gap-1 text-charcoal-600 hover:text-emerald-800" href={`/menu?table=${t.id}`} target="_blank" rel="noreferrer">
                  <ExternalLink className="h-3.5 w-3.5" /> Test
                </a>
              </div>
              <TableCard table={t} url={urlFor(t)} wifi={state.settings.wifiSsid} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TableCard({ table, url, wifi }: { table: TableDef; url: string; wifi: string }) {
  return (
    <div className="print-card arabesque relative overflow-hidden rounded-3xl bg-emerald-900 p-5 text-center text-white shadow-card" style={{ WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }}>
      <div className="pointer-events-none absolute inset-2 rounded-[1.25rem] border-2 border-gold-400/70" />
      <div className="relative">
        <div className="mb-2 flex items-center justify-center gap-2">
          <LogoMark className="h-9 w-9" />
          <div className="text-left leading-tight">
            <p className="font-display text-xl font-extrabold text-gold-300">Dubai Dhaba</p>
            <p className="text-[9px] uppercase tracking-[0.25em] text-white/70">Arabian Mandi · Ravet</p>
          </div>
        </div>
        <p className="font-display text-lg font-bold tracking-wide">Scan to Order</p>
        <div className="mx-auto my-3 w-fit rounded-2xl bg-white p-2.5">
          <QRImage value={url} size={170} alt={`QR for ${table.id}`} />
        </div>
        <p className="text-[10px] uppercase tracking-[0.3em] text-gold-300">{table.kind === "majlis" ? "Majlis Seating" : "Table"}</p>
        <p className="font-display text-5xl font-extrabold leading-none text-gold-300">{table.id}</p>
        <p className="mt-3 text-[11px] text-white/80">Order · Call Waiter · Free Wi-Fi ({wifi}) · Pay by UPI</p>
        <p className="mt-1 break-all font-mono text-[8px] text-white/40">{url}</p>
      </div>
    </div>
  );
}
