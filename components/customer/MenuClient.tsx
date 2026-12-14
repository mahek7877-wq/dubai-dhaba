"use client";

import { useSearchParams } from "next/navigation";
import { CustomerApp } from "./CustomerApp";

export function MenuClient() {
  const params = useSearchParams();
  return <CustomerApp tableParam={params.get("table")} />;
}
