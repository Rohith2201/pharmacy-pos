"use client";

import { Dashboard } from "@/app/dashboard/dashboard";
import { useApp } from "@/components/app-provider";

export default function DashboardPage() {
  const { summary, invoices, products, profile, paymentSummary } = useApp();
  return (
    <Dashboard
      summary={summary}
      invoices={invoices}
      products={products}
      ownerName={profile?.display_name}
      paymentSummary={paymentSummary}
    />
  );
}
