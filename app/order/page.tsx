"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { OnlineOrderPage } from "@/components/public/OnlineOrderPage";

function Inner() {
  const p = useSearchParams();
  return <OnlineOrderPage initialTab={p.get("tab") === "book" ? "book" : "order"} />;
}

export default function OrderPage() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
