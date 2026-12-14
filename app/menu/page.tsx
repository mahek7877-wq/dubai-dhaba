import type { Metadata } from "next";
import { Suspense } from "react";
import { MenuClient } from "@/components/customer/MenuClient";
import { StaticMenu } from "@/components/public/StaticMenu";
import { getPublicData } from "@/lib/server/public-data";
import { jsonLd, menuJsonLd, restaurantJsonLd } from "@/lib/seo";

export const revalidate = 600;

export const metadata: Metadata = {
  title: "Menu & Prices: Mandi, Al-Faham, Shawarma, Kunafa",
  description:
    "Full Dubai Dhaba menu with prices: Chicken & Mutton Mandi, Kabsa, Madfoon, Sultan Thaal platter, Al-Faham, shawarma, hummus, mezze, Dubai pistachio kunafa and more. Ravet BRT Road, Pune.",
  alternates: { canonical: "/menu" },
  openGraph: { url: "/menu", title: "Dubai Dhaba Menu & Prices | Arabian Mandi in Ravet, Pune" },
};

export default async function MenuPage() {
  const { menu, settings } = await getPublicData();
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(menuJsonLd(menu)) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(restaurantJsonLd(settings)) }} />
      <Suspense fallback={<StaticMenu menu={menu} settings={settings} />}>
        <MenuClient />
      </Suspense>
    </>
  );
}
