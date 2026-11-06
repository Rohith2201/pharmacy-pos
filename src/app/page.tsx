"use client";

import { useApp } from "@/components/app-provider";
import { Dashboard } from "@/app/dashboard/dashboard";

export default function Home() {
  const { summary, invoices, products, profile } = useApp();
  return (
    <Dashboard
      summary={summary}
      invoices={invoices}
      products={products}
      ownerName={profile?.display_name}
    />
  );
}
