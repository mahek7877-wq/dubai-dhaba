"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { CustomerApp } from "@/components/customer/CustomerApp";

function MenuInner() {
  const params = useSearchParams();
  return <CustomerApp tableParam={params.get("table")} />;
}

export default function MenuPage() {
  return (
    <Suspense fallback={null}>
      <MenuInner />
    </Suspense>
  );
}
