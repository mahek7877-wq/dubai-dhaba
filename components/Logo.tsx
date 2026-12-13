import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn("h-10 w-10", className)} aria-hidden>
      <rect width="64" height="64" rx="16" fill="#073B2C" />
      <path d="M32 9c6 6 14 9 14 21a14 14 0 0 1-28 0C18 18 26 15 32 9z" fill="none" stroke="#D4AC3A" strokeWidth="3" />
      <path d="M20 47h24M25 53h14" stroke="#D4AC3A" strokeWidth="3" strokeLinecap="round" />
      <circle cx="32" cy="30" r="4" fill="#D4AC3A" />
    </svg>
  );
}

export function Logo({ light = false, subtitle = true, className }: { light?: boolean; subtitle?: boolean; className?: string }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <LogoMark />
      <div className="leading-tight">
        <p className={cn("font-display text-xl font-extrabold tracking-wide", light ? "text-gold-300" : "text-emerald-900")}>
          Dubai Dhaba
        </p>
        {subtitle && (
          <p className={cn("text-[10px] font-semibold uppercase tracking-[0.2em]", light ? "text-white/70" : "text-charcoal-600")}>
            Arabian Mandi · Ravet, Pune
          </p>
        )}
      </div>
    </div>
  );
}
