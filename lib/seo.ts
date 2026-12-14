import { CATEGORIES } from "./menu-data";
import { SITE_URL } from "./site";
import type { MenuItem, Settings } from "./types";

export const SEO = {
  name: "Dubai Dhaba",
  title: "Dubai Dhaba — Arabian Mandi Restaurant in Ravet, Pune",
  description:
    "Dubai Dhaba on Ravet BRT Road, Pune serves authentic Arabian Mandi, Kabsa, Al-Faham chicken, Dubai-style shawarma, mezze and the viral Dubai pistachio kunafa. Family Majlis seating, online ordering, delivery & table booking.",
  keywords: [
    "Dubai Dhaba",
    "Arabian restaurant in Ravet",
    "Mandi in Pune",
    "best Mandi in Ravet",
    "Chicken Mandi Pune",
    "Mutton Mandi Pune",
    "Al Faham chicken Pune",
    "Arabian food near me",
    "Shawarma Ravet",
    "Kunafa Pune",
    "Dubai pistachio kunafa Pune",
    "Majlis seating restaurant Pune",
    "restaurant on Ravet BRT Road",
    "Arabian restaurant Pimpri Chinchwad",
    "Mandi near Akurdi Nigdi Punawale",
  ],
  areas: ["Ravet", "Punawale", "Kiwale", "Akurdi", "Nigdi", "Pradhikaran", "Tathawade", "Wakad", "Pimpri-Chinchwad"],
  cuisines: ["Arabian", "Middle Eastern", "Yemeni", "Lebanese", "Mandi", "Grill", "Desserts"],
};

/** Visible FAQ on the home page — also published as FAQPage structured data. */
export function faqs(settings: Settings): { q: string; a: string }[] {
  return [
    {
      q: "Where is Dubai Dhaba located?",
      a: `Dubai Dhaba is on ${settings.address}. It is easy to reach from Punawale, Kiwale, Akurdi, Nigdi, Tathawade and Wakad.`,
    },
    {
      q: "What are Dubai Dhaba's timings?",
      a: settings.open24Hours
        ? "Dubai Dhaba is open 24 hours, all 7 days of the week, for dine-in, takeaway and delivery. Late-night Mandi cravings are welcome!"
        : `Dubai Dhaba is ${hoursLabel(settings).toLowerCase()}.`,
    },
    {
      q: "Do you have Majlis (floor) seating for families and groups?",
      a: "Yes. Along with 12 tables for 4 guests each, we have 4 traditional Arabian Majlis floor-seating areas for groups of 6 to 8, perfect for families and the Sultan Thaal platter. You can reserve them online through our table booking page.",
    },
    {
      q: "What is Dubai Dhaba famous for?",
      a: "Our slow-smoked Chicken and Mutton Mandi, the Sultan Thaal sharing platter, charcoal-grilled Al-Faham chicken, Dubai-style shawarma and the viral Dubai pistachio chocolate kunafa.",
    },
    {
      q: "Can I order Mandi online for delivery or takeaway?",
      a: `Yes. Order online at ${SITE_URL}/order for home delivery around Ravet and nearby areas, or choose takeaway and pick up from the restaurant. You can pay by UPI, cash on delivery or at pickup.`,
    },
    {
      q: "How can I book a table at Dubai Dhaba?",
      a: `Book online at ${SITE_URL}/order?tab=book, or call us on ${settings.phone}.`,
    },
    {
      q: "Do you serve vegetarian food?",
      a: "Yes. We have Paneer Tikka Mandi, Soya Chaap Mandi, Royal Veg Mandi, falafel, hummus, mezze platters and many desserts for vegetarians.",
    },
  ];
}

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function to12h(t: string): string {
  const [h, m] = t.split(":").map(Number);
  return new Date(2000, 0, 1, h || 0, m || 0).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });
}

/** Human text for opening hours, e.g. "Open 24 hours, all 7 days". */
export function hoursLabel(settings: Settings): string {
  return settings.open24Hours ? "Open 24 hours, all 7 days" : `Open daily, ${to12h(settings.openTime)} – ${to12h(settings.closeTime)}`;
}

function openingHoursSpec(settings: Settings) {
  return [
    {
      "@type": "OpeningHoursSpecification",
      dayOfWeek: DAYS.map((d) => `https://schema.org/${d}`),
      opens: settings.open24Hours ? "00:00" : settings.openTime,
      closes: settings.open24Hours ? "23:59" : settings.closeTime,
    },
  ];
}

function telE164(phone: string): string {
  const d = phone.replace(/\D/g, "");
  return d.length === 10 ? `+91${d}` : d.startsWith("91") ? `+${d}` : `+${d}`;
}

/** schema.org Restaurant — what Google uses for the local business panel & rich results. */
export function restaurantJsonLd(settings: Settings) {
  return {
    "@context": "https://schema.org",
    "@type": "Restaurant",
    "@id": `${SITE_URL}/#restaurant`,
    name: settings.restaurantName,
    url: SITE_URL,
    image: [`${SITE_URL}/opengraph-image`],
    logo: `${SITE_URL}/icon.svg`,
    description: SEO.description,
    telephone: telE164(settings.phone),
    priceRange: "₹₹",
    openingHoursSpecification: openingHoursSpec(settings),
    currenciesAccepted: "INR",
    paymentAccepted: "Cash, UPI, Credit Card, Debit Card",
    servesCuisine: SEO.cuisines,
    address: {
      "@type": "PostalAddress",
      streetAddress: "Ravet BRT Road, Ravet",
      addressLocality: "Pune",
      addressRegion: "Maharashtra",
      postalCode: "412101",
      addressCountry: "IN",
    },
    areaServed: SEO.areas.map((a) => ({ "@type": "Place", name: `${a}, Pune` })),
    hasMenu: `${SITE_URL}/menu`,
    acceptsReservations: settings.bookingEnabled ? `${SITE_URL}/order?tab=book` : "False",
    potentialAction: [
      {
        "@type": "OrderAction",
        target: { "@type": "EntryPoint", urlTemplate: `${SITE_URL}/order`, actionPlatform: ["http://schema.org/DesktopWebPlatform", "http://schema.org/MobileWebPlatform"] },
        deliveryMethod: ["http://purl.org/goodrelations/v1#DeliveryModeOwnFleet", "http://purl.org/goodrelations/v1#DeliveryModePickUp"],
      },
      ...(settings.bookingEnabled
        ? [{ "@type": "ReserveAction", target: { "@type": "EntryPoint", urlTemplate: `${SITE_URL}/order?tab=book` }, result: { "@type": "FoodEstablishmentReservation", name: "Table reservation" } }]
        : []),
    ],
  };
}

/** schema.org Menu with every section, dish and ₹ price. */
export function menuJsonLd(menu: MenuItem[]) {
  return {
    "@context": "https://schema.org",
    "@type": "Menu",
    "@id": `${SITE_URL}/menu#menu`,
    name: "Dubai Dhaba Menu",
    url: `${SITE_URL}/menu`,
    inLanguage: "en-IN",
    hasMenuSection: CATEGORIES.map((c) => ({
      "@type": "MenuSection",
      name: c.name,
      hasMenuItem: menu
        .filter((m) => m.category === c.id)
        .map((m) => ({
          "@type": "MenuItem",
          name: m.name,
          description: m.description,
          ...(m.image && m.image.startsWith("https://") ? { image: m.image } : {}),
          suitableForDiet: m.isVeg ? "https://schema.org/VegetarianDiet" : undefined,
          offers: (m.variants?.length ? m.variants : [{ id: "base", name: "", price: m.price }]).map((v) => ({
            "@type": "Offer",
            name: v.name || undefined,
            price: v.price,
            priceCurrency: "INR",
            availability: m.inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
          })),
        })),
    })).filter((s) => s.hasMenuItem.length > 0),
  };
}

export function faqJsonLd(items: { q: string; a: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };
}

/** Safe JSON-LD script tag content (prevents breaking out of the <script>). */
export function jsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
