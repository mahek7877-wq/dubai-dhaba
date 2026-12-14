import Link from "next/link";
import { CalendarDays, Flame, ShoppingBag, Sofa, Sparkles, UtensilsCrossed } from "lucide-react";
import { Logo } from "@/components/Logo";
import { LiveInfo } from "@/components/public/LiveInfo";

const HIGHLIGHTS = [
  { icon: Flame, title: "Smoky Mandi & Al-Faham", text: "Slow-cooked Yemeni mandi, kabsa, madfoon and charcoal-grilled Al-Faham, the Arabian way." },
  { icon: Sofa, title: "Traditional Majlis seating", text: "Floor-seating Majlis for families and groups. Share the royal Sultan Thaal platter." },
  { icon: Sparkles, title: "Viral Dubai desserts", text: "Pistachio chocolate kunafa, cream cheese kunafa, baklava, Umm Ali and luqaimat." },
];

const SIGNATURES = ["Chicken & Mutton Mandi", "Sultan Thaal (Serves 4–8)", "Al-Faham Chicken", "Dubai-style Shawarma", "Arabian Mezze Platter", "Dubai Pistachio Kunafa"];

export default function Home() {
  return (
    <main className="arabesque min-h-screen bg-emerald-950 text-white">
      <div className="mx-auto max-w-5xl px-4 pb-16 pt-6">
        <nav className="flex items-center justify-between">
          <Logo light />
          <Link href="/menu" className="btn bg-gold-400 px-4 text-emerald-950 hover:bg-gold-300">
            Menu
          </Link>
        </nav>

        <section className="pt-14 text-center sm:pt-20">
          <p className="text-xs font-bold uppercase tracking-[0.35em] text-gold-300">Ravet BRT Road · Pune</p>
          <h1 className="mt-4 font-display text-4xl font-extrabold leading-tight text-white sm:text-6xl">
            Royal Arabian Mandi,
            <br />
            <span className="text-gold-300">Dhaba-style warmth.</span>
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-white/70">
            Ahlan wa Sahlan! Authentic Mandi, Kabsa, Al-Faham grills, mezze and Dubai&apos;s viral desserts, served at your table, in our Majlis, or delivered to your door.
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
        </section>

        <section className="mt-16 grid gap-4 sm:grid-cols-3">
          {HIGHLIGHTS.map(({ icon: Icon, title, text }) => (
            <div key={title} className="rounded-3xl bg-white/5 p-5 ring-1 ring-gold-400/20">
              <Icon className="h-7 w-7 text-gold-300" />
              <h2 className="mt-3 font-display text-xl font-bold">{title}</h2>
              <p className="mt-1 text-sm text-white/65">{text}</p>
            </div>
          ))}
        </section>

        <section className="mt-12 rounded-3xl bg-gradient-to-br from-emerald-800 to-emerald-900 p-6 ring-1 ring-gold-400/30">
          <h2 className="font-display text-2xl font-bold text-gold-300">Signature dishes</h2>
          <ul className="mt-4 grid gap-2 sm:grid-cols-2">
            {SIGNATURES.map((s) => (
              <li key={s} className="flex items-center gap-2 text-white/85">
                <span className="h-1.5 w-1.5 rounded-full bg-gold-400" /> {s}
              </li>
            ))}
          </ul>
          <Link href="/menu" className="mt-5 inline-flex text-sm font-bold text-gold-300 hover:underline">
            See the full menu with prices →
          </Link>
        </section>

        <section className="mt-12">
          <h2 className="mb-4 font-display text-2xl font-bold">Visit us</h2>
          <LiveInfo />
        </section>

        <footer className="mt-16 border-t border-white/10 pt-6 text-center text-xs text-white/40">
          © {new Date().getFullYear()} Dubai Dhaba · Ravet, Pune · Prices in ₹, GST extra
        </footer>
      </div>
    </main>
  );
}
