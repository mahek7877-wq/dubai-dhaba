import type { Metadata } from "next";
import { StaffPortal } from "@/components/staff/StaffPortal";

export const metadata: Metadata = { title: "Staff — Dubai Dhaba" };

export default function StaffPage() {
  return <StaffPortal />;
}
