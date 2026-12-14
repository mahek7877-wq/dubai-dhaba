import type { Metadata } from "next";
import { KitchenDisplay } from "@/components/KitchenDisplay";

export const metadata: Metadata = { title: { absolute: "Kitchen Display — Dubai Dhaba" }, robots: { index: false, follow: false } };

export default function KitchenPage() {
  return <KitchenDisplay />;
}
