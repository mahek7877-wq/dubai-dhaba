/** Public website address, e.g. https://dubaidhaba.in (set NEXT_PUBLIC_SITE_URL in Vercel). */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://dubaidhaba.in").trim().replace(/\/+$/, "");

/** Base URL for QR codes & shared links: owner's override → site URL. */
export function publicBase(override?: string): string {
  return (override?.trim() || SITE_URL).replace(/\/+$/, "");
}
