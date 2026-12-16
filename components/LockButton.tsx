"use client";

import { Lock } from "lucide-react";
import { cn } from "@/lib/utils";

/** Logs this device out of the PIN-protected staff screens. */
export function LockButton({ className, dark = true }: { className?: string; dark?: boolean }) {
  const lock = async () => {
    if (!window.confirm("Lock this screen? The PIN will be needed again.")) return;
    try {
      let key: string | null = null;
      try {
        key = localStorage.getItem("dubai-dhaba:view-key");
        localStorage.removeItem("dubai-dhaba:view-key");
      } catch {}
      await fetch("/api/unlock", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key }) });
    } catch {}
    const here = window.location.pathname + window.location.search;
    const need = here.startsWith("/admin") || here.startsWith("/qr") ? "admin" : "staff";
    window.location.replace(`/unlock?next=${encodeURIComponent(here)}&need=${need}`);
  };
  return (
    <button onClick={lock} title="Lock screen" className={cn("btn px-3", dark ? "bg-white/10 text-white hover:bg-white/20" : "btn-ghost", className)}>
      <Lock className="h-4 w-4" />
    </button>
  );
}
