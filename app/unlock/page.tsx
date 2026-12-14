"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Delete, Lock } from "lucide-react";
import { Logo } from "@/components/Logo";

const LABELS: Record<string, string> = {
  "/admin": "Owner Admin",
  "/qr": "QR Generator",
  "/kitchen": "Kitchen Display",
  "/waiter": "Waiter Screen",
};

function safeNext(n: string | null): string {
  if (!n || !n.startsWith("/") || n.startsWith("//")) return "/admin";
  return n;
}

function Unlock() {
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const need = params.get("need") === "admin" ? "admin" : "staff";
  const label = LABELS[`/${next.split(/[/?]/)[1] ?? ""}`] ?? "Staff area";
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (p: string) => {
    if (p.length < 4 || busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: p, need }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (data.ok) {
        window.location.replace(next);
        return;
      }
      setError(data.error ?? "Wrong PIN");
      setPin("");
    } catch {
      setError("No internet connection. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) setPin((p) => (p + e.key).slice(0, 8));
      else if (e.key === "Backspace") setPin((p) => p.slice(0, -1));
      else if (e.key === "Enter") void submit(pin);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <main className="arabesque flex min-h-screen flex-col items-center bg-emerald-950 px-4 py-10 text-white">
      <Logo light />
      <div className="mt-8 flex h-14 w-14 items-center justify-center rounded-2xl bg-gold-400 text-emerald-950">
        <Lock className="h-7 w-7" />
      </div>
      <h1 className="mt-3 font-display text-2xl font-bold text-gold-300">{label}</h1>
      <p className="text-sm text-white/60">{need === "admin" ? "Enter the Owner PIN" : "Enter the Staff PIN"}</p>
      <div className="my-6 flex h-4 justify-center gap-2.5" aria-label={`${pin.length} digits entered`}>
        {Array.from({ length: Math.max(6, pin.length) }).map((_, i) => (
          <span key={i} className={`h-3.5 w-3.5 rounded-full ${i < pin.length ? "bg-gold-400" : "bg-white/20"}`} />
        ))}
      </div>
      {error && <p className="mb-4 rounded-xl bg-red-600/90 px-4 py-2 text-sm font-semibold">{error}</p>}
      <div className="grid w-full max-w-xs grid-cols-3 gap-3">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <button key={d} onClick={() => setPin((p) => (p + d).slice(0, 8))} className="rounded-2xl bg-white/10 py-4 text-2xl font-bold transition hover:bg-white/20 active:scale-95">
            {d}
          </button>
        ))}
        <button onClick={() => setPin((p) => p.slice(0, -1))} className="flex items-center justify-center rounded-2xl bg-white/5 py-4" aria-label="Delete digit">
          <Delete className="h-6 w-6" />
        </button>
        <button onClick={() => setPin((p) => (p + "0").slice(0, 8))} className="rounded-2xl bg-white/10 py-4 text-2xl font-bold transition hover:bg-white/20 active:scale-95">
          0
        </button>
        <button onClick={() => submit(pin)} disabled={pin.length < 4 || busy} className="rounded-2xl bg-gold-400 py-4 text-sm font-extrabold text-emerald-950 disabled:opacity-40">
          {busy ? "…" : "Unlock"}
        </button>
      </div>
      <p className="mt-8 max-w-xs text-center text-xs text-white/40">This device stays unlocked for 30 days. Use the lock button on the screen to log out.</p>
    </main>
  );
}

export default function UnlockPage() {
  return (
    <Suspense fallback={null}>
      <Unlock />
    </Suspense>
  );
}
