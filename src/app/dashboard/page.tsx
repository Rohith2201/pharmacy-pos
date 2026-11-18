"use client";

import { Dashboard } from "@/app/dashboard/dashboard";
import { useApp } from "@/components/app-provider";

export default function DashboardPage() {
  const {
    summary,
    branchSummaries,
    invoices,
    products,
    profile,
    paymentSummary,
    allBranches,
  } = useApp();
  return (
    <Dashboard
      summary={summary}
      branchSummaries={branchSummaries}
      invoices={invoices}
      products={products}
      ownerName={profile?.display_name}
      paymentSummary={paymentSummary}
      allBranches={allBranches}
    />
  );
}
