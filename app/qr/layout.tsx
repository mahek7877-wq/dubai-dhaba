import type { Metadata } from "next";

export const metadata: Metadata = { title: "QR Generator — Dubai Dhaba", robots: { index: false, follow: false } };

export default function QRLayout({ children }: { children: React.ReactNode }) {
  return children;
}
