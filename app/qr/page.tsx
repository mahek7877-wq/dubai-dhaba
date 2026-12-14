"use client";

import Link from "next/link";
import { LayoutDashboard } from "lucide-react";
import { Logo } from "@/components/Logo";
import { LockButton } from "@/components/LockButton";
import { QRGenerator } from "@/components/admin/QRGenerator";
import { useAppState } from "@/lib/store";

export default function QRPage() {
  const state = useAppState();
  return (
    <div className="min-h-screen bg-charcoal-50">
      <header className="no-print bg-emerald-900 text-white shadow">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3">
          <Logo light />
          <span className="hidden rounded-md bg-white/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-gold-300 sm:inline">QR Generator</span>
          <div className="ml-auto flex gap-2">
            <Link href="/admin" className="btn bg-white/10 px-3 text-white hover:bg-white/20">
              <LayoutDashboard className="h-4 w-4" /> <span className="hidden sm:inline">Admin</span>
            </Link>
            <LockButton />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl p-4">{state ? <QRGenerator state={state} /> : <p className="py-20 text-center text-charcoal-400">Loading…</p>}</main>
    </div>
  );
}
