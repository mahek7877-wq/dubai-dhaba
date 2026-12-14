import type { Metadata } from "next";
import { StaffPortal } from "@/components/staff/StaffPortal";

export const metadata: Metadata = { title: { absolute: "Staff — Dubai Dhaba" }, robots: { index: false, follow: false } };

export default function StaffPage() {
  return <StaffPortal />;
}
