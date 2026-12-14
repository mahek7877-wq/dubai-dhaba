import Link from "next/link";
import { CalendarDays, Clock, Flame, ShoppingBag, Sofa, Sparkles, UtensilsCrossed } from "lucide-react";
import { Logo } from "@/components/Logo";
import { LiveInfo } from "@/components/public/LiveInfo";
import { getPublicData } from "@/lib/server/public-data";
import { faqJsonLd, faqs, hoursLabel, jsonLd, restaurantJsonLd, SEO } from "@/lib/seo";
import { formatINR } from "@/lib/utils";

export const revalidate = 600;

const HIGHLIGHTS = [
  { icon: Flame, title: "Smoky Mandi & Al-Faham", text: "Slow-cooked Yemeni mandi, kabsa, madfoon and charcoal-grilled Al-Faham, the Arabian way." },
  { icon: Sofa, title: "12 tables + 4 Majlis", text: "12 tables for 4 guests each, plus 4 traditional floor-seating Majlis for groups of 6–8. Share the royal Sultan Thaal platter." },
  { icon: Sparkles, title: "Viral Dubai desserts", text: "Pistachio chocolate kunafa, cream cheese kunafa, baklava, Umm Ali and luqaimat." },
];

export default async function Home() {
  const { settings, menu } = await getPublicData();
  const popular = menu.filter((m) => m.tags.includes("Bestseller") || m.tags.includes("Viral")).slice(0, 8);
  const faq = faqs(settings);

  return (
    <main className="arabesque min-h-screen bg-emerald-950 text-white">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(restaurantJsonLd(settings)) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(faqJsonLd(faq)) }} />

      <div className="mx-auto max-w-5xl px-4 pb-16 pt-6">
        <nav className="flex items-center justify-between" aria-label="Main">
          <Logo light />
          <Link href="/menu" className="btn bg-gold-400 px-4 text-emerald-950 hover:bg-gold-300">
            Menu
          </Link>
        </nav>

        <header className="pt-14 text-center sm:pt-20">
          <p className="text-xs font-bold uppercase tracking-[0.35em] text-gold-300">Ravet BRT Road · Pune</p>
          <p className="mx-auto mt-3 inline-flex items-center gap-2 rounded-full bg-gold-400/15 px-4 py-1.5 text-sm font-bold text-gold-300 ring-1 ring-gold-400/40">
            <Clock className="h-4 w-4" aria-hidden /> {hoursLabel(settings)}
          </p>
          <h1 className="mt-4 font-display text-4xl font-extrabold leading-tight text-white sm:text-6xl">
            Arabian Mandi Restaurant
            <br />
            <span className="text-gold-300">in Ravet, Pune</span>
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-white/75">
            Ahlan wa Sahlan! Dubai Dhaba brings royal Arabian Mandi with Dhaba-style warmth: authentic Mandi, Kabsa, Al-Faham grills, mezze and
            Dubai&apos;s viral desserts, served at your table, in our Majlis, or delivered to your door.
          </p>
          <div className="mx-auto mt-8 flex max-w-lg flex-col gap-3 sm:flex-row">
            <Link href="/menu" className="btn flex-1 bg-gold-400 py-4 text-base text-emerald-950 hover:bg-gold-300">
              <UtensilsCrossed className="h-5 w-5" /> View Menu
            </Link>
            <Link href="/order" className="btn flex-1 bg-white/10 py-4 text-base text-white ring-1 ring-gold-400/40 hover:bg-white/15">
              <ShoppingBag className="h-5 w-5" /> Order Online
            </Link>
            <Link href="/order?tab=book" className="btn flex-1 bg-white/10 py-4 text-base text-white ring-1 ring-gold-400/40 hover:bg-white/15">
              <CalendarDays className="h-5 w-5" /> Book a Table
            </Link>
          </div>
        </header>

        <section className="mt-16 grid gap-4 sm:grid-cols-3" aria-label="Why Dubai Dhaba">
          {HIGHLIGHTS.map(({ icon: Icon, title, text }) => (
            <div key={title} className="rounded-3xl bg-white/5 p-5 ring-1 ring-gold-400/20">
              <Icon className="h-7 w-7 text-gold-300" aria-hidden />
              <h2 className="mt-3 font-display text-xl font-bold">{title}</h2>
              <p className="mt-1 text-sm text-white/70">{text}</p>
            </div>
          ))}
        </section>

        {popular.length > 0 && (
          <section className="mt-12 rounded-3xl bg-gradient-to-br from-emerald-800 to-emerald-900 p-6 ring-1 ring-gold-400/30">
            <h2 className="font-display text-2xl font-bold text-gold-300">Popular at Dubai Dhaba</h2>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {popular.map((m) => {
                const from = m.variants?.length ? Math.min(...m.variants.map((v) => v.price)) : m.price;
                return (
                  <li key={m.id} className="rounded-2xl bg-white/5 p-3">
                    <h3 className="flex items-baseline justify-between gap-2 font-semibold">
                      <span>{m.name}</span>
                      <span className="shrink-0 text-sm text-gold-300">
                        {m.variants?.length ? "from " : ""}
                        {formatINR(from)}
                      </span>
                    </h3>
                    <p className="mt-0.5 text-xs text-white/65">{m.description}</p>
                  </li>
                );
              })}
            </ul>
            <Link href="/menu" className="mt-5 inline-flex text-sm font-bold text-gold-300 hover:underline">
              See the full Dubai Dhaba menu with prices →
            </Link>
          </section>
        )}

        <section className="mt-12 grid gap-6 sm:grid-cols-2">
          <div>
            <h2 className="font-display text-2xl font-bold">Authentic Arabian food in Pimpri-Chinchwad</h2>
            <p className="mt-3 text-sm leading-relaxed text-white/75">
              Looking for the best Mandi near you? Dubai Dhaba on Ravet BRT Road serves Chicken Mandi, Mutton Mandi, Fish Mandi, Saudi Kabsa,
              Madfoon, Madhbi, Machboos and Zurbian, cooked the traditional way with fragrant long-grain rice, Dakous and Marag. Pair it with
              hummus, mutabbal, falafel and fattoush, or share our Sultan Thaal platter for 4, 6 or 8 people.
            </p>
            <p className="mt-3 text-sm leading-relaxed text-white/75">
              Craving something sweet? Try the viral Dubai pistachio chocolate kunafa, cream cheese kunafa, baklava, Umm Ali or luqaimat with
              date syrup, with Arabic qahwa or Sulaimani tea.
            </p>
          </div>
          <div>
            <h2 className="font-display text-2xl font-bold">Delivery & takeaway near Ravet</h2>
            <p className="mt-3 text-sm leading-relaxed text-white/75">
              Order online for delivery or takeaway across {SEO.areas.slice(0, -1).join(", ")} and nearby {SEO.areas[SEO.areas.length - 1]}. Pay
              by UPI, cash on delivery or at pickup, and track your order live.
            </p>
            <ul className="mt-3 flex flex-wrap gap-2 text-xs">
              {SEO.areas.map((a) => (
                <li key={a} className="rounded-full bg-white/10 px-3 py-1 text-white/80">
                  {a}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="mt-12" aria-labelledby="visit">
          <h2 id="visit" className="mb-4 font-display text-2xl font-bold">
            Visit Dubai Dhaba
          </h2>
          <LiveInfo />
        </section>

        <section className="mt-12" aria-labelledby="faq">
          <h2 id="faq" className="mb-4 font-display text-2xl font-bold">
            Frequently asked questions
          </h2>
          <div className="space-y-2">
            {faq.map((f) => (
              <details key={f.q} className="group rounded-2xl bg-white/5 p-4 ring-1 ring-gold-400/15">
                <summary className="cursor-pointer list-none font-semibold text-white marker:hidden">
                  <span className="mr-2 text-gold-300 group-open:hidden">+</span>
                  <span className="mr-2 hidden text-gold-300 group-open:inline">−</span>
                  {f.q}
                </summary>
                <p className="mt-2 text-sm text-white/75">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        <footer className="mt-16 border-t border-white/10 pt-6 text-center text-xs text-white/50">
          <p>
            <strong className="text-white/70">Dubai Dhaba</strong> · {settings.address} · <a href={`tel:${settings.phone.replace(/[^\d+]/g, "")}`}>{settings.phone}</a> ·{" "}
            {hoursLabel(settings)}
          </p>
          <p className="mt-1">© {new Date().getFullYear()} Dubai Dhaba · Prices in ₹, GST extra</p>
        </footer>
      </div>
    </main>
  );
}
