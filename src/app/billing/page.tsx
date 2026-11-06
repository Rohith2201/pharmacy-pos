"use client";

import { Billing } from "@/app/billing/billing";
import { useApp } from "@/components/app-provider";

export default function BillingPage() {
  const { products, refresh } = useApp();
  return <Billing products={products} onSaved={() => void refresh()} />;
}
