import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Order Online & Book a Table",
  alternates: { canonical: "/order" },
  description: "Order Arabian Mandi, Al-Faham, Shawarma & Kunafa for delivery or takeaway, or reserve your table / Majlis at Dubai Dhaba, Ravet BRT Road, Pune.",
};

export default function OrderLayout({ children }: { children: React.ReactNode }) {
  return children;
}
