import type { Metadata } from "next";
import { WaiterScreen } from "@/components/waiter/WaiterScreen";

export const metadata: Metadata = { title: { absolute: "Waiter — Dubai Dhaba" }, robots: { index: false, follow: false } };

export default function WaiterPage() {
  return <WaiterScreen />;
}
