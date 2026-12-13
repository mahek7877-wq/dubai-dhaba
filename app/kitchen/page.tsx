import type { Metadata } from "next";
import { KitchenDisplay } from "@/components/KitchenDisplay";

export const metadata: Metadata = { title: "Kitchen Display — Dubai Dhaba" };

export default function KitchenPage() {
  return <KitchenDisplay />;
}
