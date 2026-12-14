import { CATEGORIES } from "@/lib/menu-data";
import type { MenuItem, Settings } from "@/lib/types";
import { formatINR } from "@/lib/utils";

/**
 * Server-rendered menu (real HTML with dishes & ₹ prices) — what search engines index,
 * and what visitors see for a moment while the interactive menu loads.
 */
export function StaticMenu({ menu, settings }: { menu: MenuItem[]; settings: Settings }) {
  return (
    <div className="mx-auto min-h-screen max-w-2xl bg-charcoal-50 pb-16">
      <header className="arabesque bg-emerald-900 px-4 pb-6 pt-5 text-white">
        <p className="font-display text-xl font-extrabold text-gold-300">Dubai Dhaba</p>
        <h1 className="mt-2 font-display text-2xl font-bold">Menu & Prices: Arabian Mandi, Grills, Shawarma & Kunafa</h1>
        <p className="mt-1 text-sm text-white/70">{settings.address}</p>
      </header>
      <main className="px-4">
        {CATEGORIES.map((c) => {
          const items = menu.filter((m) => m.category === c.id);
          if (!items.length) return null;
          return (
            <section key={c.id} className="pt-6">
              <h2 className="mb-3 font-display text-xl font-bold text-emerald-900">{c.name}</h2>
              <ul className="space-y-3">
                {items.map((m) => (
                  <li key={m.id} className="rounded-2xl bg-white p-3 shadow-card">
                    <h3 className="flex items-baseline justify-between gap-3 font-semibold text-charcoal-900">
                      <span>
                        {m.name} <span className="text-xs font-normal text-charcoal-400">({m.isVeg ? "Veg" : "Non-veg"})</span>
                      </span>
                      <span className="shrink-0 text-emerald-900">
                        {m.variants?.length ? m.variants.map((v) => `${v.name} ${formatINR(v.price)}`).join(" · ") : formatINR(m.price)}
                      </span>
                    </h3>
                    <p className="mt-1 text-xs text-charcoal-600">{m.description}</p>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
        <p className="mt-8 text-center text-xs text-charcoal-400">Prices in ₹ · {settings.gstRate}% GST extra · Call {settings.phone}</p>
      </main>
    </div>
  );
}
