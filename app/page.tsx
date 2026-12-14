import Link from "next/link";
import { ChefHat, LayoutDashboard, QrCode, ShoppingBag, Smartphone, Users } from "lucide-react";
import { Logo } from "@/components/Logo";
import { TABLES } from "@/lib/config";

const CARDS = [
  { href: "/menu?table=T1", title: "Customer Menu", desc: "Scan-to-order experience for Table T1", icon: Smartphone },
  { href: "/kitchen", title: "Kitchen Display", desc: "Live KDS for the kitchen tablet / TV", icon: ChefHat },
  { href: "/admin", title: "Owner Dashboard", desc: "Tables, payments, menu, stock & sales", icon: LayoutDashboard },
  { href: "/admin?tab=qr", title: "QR Generator", desc: "Print branded table cards", icon: QrCode },
  { href: "/order", title: "Order Online & Book", desc: "Public page for delivery, takeaway & table booking", icon: ShoppingBag },
  { href: "/staff", title: "Staff Login", desc: "Manager & waiter app with PIN login", icon: Users },
];

export default function Home() {
  return (
    <main className="arabesque min-h-screen bg-emerald-950 px-4 py-10 text-white">
      <div className="mx-auto max-w-4xl">
        <Logo light />
        <h1 className="mt-8 font-display text-4xl font-extrabold text-gold-300 sm:text-5xl">Smart QR Ordering</h1>
        <p className="mt-2 max-w-xl text-white/70">
          Ravet BRT Road, Pune · Table ordering, kitchen display, UPI billing, WhatsApp reports and Google review booster — all in one system.
        </p>

        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {CARDS.map(({ href, title, desc, icon: Icon }) => (
            <Link key={href} href={href} className="group rounded-3xl bg-white/5 p-5 ring-1 ring-gold-400/20 transition hover:bg-white/10 hover:ring-gold-400/60">
              <Icon className="h-8 w-8 text-gold-300" />
              <p className="mt-3 text-lg font-bold">{title}</p>
              <p className="text-sm text-white/60">{desc}</p>
              <p className="mt-3 text-xs font-semibold text-gold-300 group-hover:underline">Open →</p>
            </Link>
          ))}
        </div>

        <h2 className="mt-10 text-sm font-bold uppercase tracking-widest text-white/50">Quick table links</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {TABLES.map((t) => (
            <Link
              key={t.id}
              href={`/menu?table=${t.id}`}
              className={`rounded-xl px-3 py-2 text-sm font-bold ring-1 transition hover:bg-gold-400 hover:text-emerald-950 ${
                t.kind === "majlis" ? "bg-gold-400/10 text-gold-300 ring-gold-400/40" : "bg-white/5 ring-white/10"
              }`}
            >
              {t.id}
            </Link>
          ))}
        </div>
      </div>
    </main>
  );
}
