"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ChefHat, ChevronUp, LayoutDashboard, QrCode, Smartphone, Wrench } from "lucide-react";
import { cn } from "@/lib/utils";
import { Suspense } from "react";

const KEY = "dubai-dhaba:devbar";
const ENABLED = process.env.NEXT_PUBLIC_SHOW_DEVBAR !== "false";

const LINKS = [
  { href: "/menu?table=T1", label: "Customer (T1)", icon: Smartphone, match: (p: string) => p.startsWith("/menu") },
  { href: "/kitchen", label: "Kitchen (KDS)", icon: ChefHat, match: (p: string) => p.startsWith("/kitchen") },
  { href: "/admin", label: "Admin", icon: LayoutDashboard, match: (p: string, tab: string | null) => p.startsWith("/admin") && tab !== "qr" },
  { href: "/admin?tab=qr", label: "QR Generator", icon: QrCode, match: (p: string, tab: string | null) => p.startsWith("/admin") && tab === "qr" },
];

function DevBarInner() {
  const pathname = usePathname();
  const params = useSearchParams();
  const tab = params.get("tab");
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    try {
      setOpen(localStorage.getItem(KEY) !== "closed");
    } catch {
      setOpen(true);
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "d") {
        e.preventDefault();
        setOpen((o) => {
          const n = !o;
          try {
            localStorage.setItem(KEY, n ? "open" : "closed");
          } catch {}
          return n;
        });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const set = (v: boolean) => {
    setOpen(v);
    try {
      localStorage.setItem(KEY, v ? "open" : "closed");
    } catch {}
  };

  // Guests scanning a table QR must never see staff/demo navigation.
  if (!ENABLED || !mounted || pathname.startsWith("/menu") || pathname.startsWith("/order") || pathname.startsWith("/staff")) return null;

  if (!open) {
    return (
      <button
        onClick={() => set(true)}
        title="Show demo navigation (Ctrl+Shift+D)"
        className="no-print fixed bottom-3 left-3 z-[90] flex items-center gap-1 rounded-full bg-charcoal-900/80 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-gold-300 shadow-lg backdrop-blur hover:bg-charcoal-900"
      >
        <Wrench className="h-3 w-3" /> Dev
      </button>
    );
  }

  return (
    <div className="no-print relative z-[90] border-b border-gold-500/30 bg-charcoal-950 text-white">
      <div className="no-scrollbar mx-auto flex max-w-7xl items-center gap-1 overflow-x-auto px-2 py-1.5 text-xs">
        <span className="mr-1 flex shrink-0 items-center gap-1 rounded-md bg-gold-400/15 px-2 py-1 font-bold uppercase tracking-wider text-gold-300">
          <Wrench className="h-3 w-3" /> Demo
        </span>
        {LINKS.map((l) => {
          const active = l.match(pathname, tab);
          const Icon = l.icon;
          return (
            <Link
              key={l.href}
              href={l.href}
              className={cn(
                "flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition",
                active ? "bg-gold-400 text-emerald-950" : "text-white/80 hover:bg-white/10 hover:text-white",
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {l.label}
            </Link>
          );
        })}
        <span className="ml-auto hidden shrink-0 pl-2 text-white/40 md:inline">Open each in a separate tab — they sync live</span>
        <button onClick={() => set(false)} className="ml-2 shrink-0 rounded-md p-1 text-white/60 hover:bg-white/10" title="Hide (Ctrl+Shift+D)">
          <ChevronUp className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

export function DevBar() {
  return (
    <Suspense fallback={null}>
      <DevBarInner />
    </Suspense>
  );
}
