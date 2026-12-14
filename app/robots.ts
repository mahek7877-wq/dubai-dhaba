import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: ["/", "/menu", "/order"], disallow: ["/admin", "/kitchen", "/qr", "/waiter", "/staff", "/unlock", "/api/"] }],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
