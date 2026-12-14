import type { Metadata } from "next";

export const metadata: Metadata = { title: { absolute: "Staff login — Dubai Dhaba" }, robots: { index: false, follow: false } };

export default function UnlockLayout({ children }: { children: React.ReactNode }) {
  return children;
}
