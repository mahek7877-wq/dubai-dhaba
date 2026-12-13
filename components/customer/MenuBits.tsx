import { Flame, Sparkles, Star, TrendingUp, Zap } from "lucide-react";
import type { DishTag, OrderStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

export function VegMark({ veg }: { veg: boolean }) {
  return <span className={veg ? "veg-mark" : "nonveg-mark"} aria-label={veg ? "Veg" : "Non-veg"} title={veg ? "Veg" : "Non-veg"} />;
}

const TAG_STYLE: Record<DishTag, { cls: string; icon: React.ComponentType<{ className?: string }> }> = {
  Bestseller: { cls: "bg-gold-100 text-gold-700", icon: Star },
  "Chef Special": { cls: "bg-emerald-50 text-emerald-800", icon: Sparkles },
  Viral: { cls: "bg-fuchsia-50 text-fuchsia-700", icon: TrendingUp },
  Spicy: { cls: "bg-red-50 text-red-700", icon: Flame },
  New: { cls: "bg-sky-50 text-sky-700", icon: Zap },
};

export function TagChip({ tag }: { tag: DishTag }) {
  const s = TAG_STYLE[tag];
  const Icon = s.icon;
  return (
    <span className={cn("chip", s.cls)}>
      <Icon className="h-3 w-3" />
      {tag}
    </span>
  );
}

export const STATUS_STEPS: { key: OrderStatus; label: string }[] = [
  { key: "received", label: "Order Received" },
  { key: "preparing", label: "Preparing in Kitchen" },
  { key: "ready", label: "Ready" },
  { key: "served", label: "Served" },
];

export function statusIndex(s: OrderStatus): number {
  return STATUS_STEPS.findIndex((x) => x.key === s);
}

export function ProgressTracker({ status, compact = false }: { status: OrderStatus; compact?: boolean }) {
  const idx = statusIndex(status);
  const pct = (idx / (STATUS_STEPS.length - 1)) * 100;
  return (
    <div>
      <div className="relative mx-3 h-1.5 rounded-full bg-charcoal-100">
        <div className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-emerald-700 to-gold-400 transition-all duration-700" style={{ width: `${pct}%` }} />
        <div className="absolute inset-0 flex items-center justify-between">
          {STATUS_STEPS.map((s, i) => (
            <span
              key={s.key}
              className={cn(
                "-mx-1.5 h-3.5 w-3.5 rounded-full border-2 transition",
                i < idx && "border-emerald-700 bg-emerald-700",
                i === idx && "animate-pulseRing border-gold-500 bg-gold-400",
                i > idx && "border-charcoal-200 bg-white",
              )}
            />
          ))}
        </div>
      </div>
      {!compact && (
        <div className="mt-2 grid grid-cols-4 text-center text-[10px] font-semibold leading-tight sm:text-xs">
          {STATUS_STEPS.map((s, i) => (
            <span key={s.key} className={cn(i <= idx ? "text-emerald-900" : "text-charcoal-400")}>
              {s.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
