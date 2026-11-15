"use client";

import { History } from "@/app/invoices/history";
import { useApp } from "@/components/app-provider";

export default function InvoicesPage() {
  const { invoices, refresh, allBranches, profile } = useApp();
  return <History invoices={invoices} allBranches={allBranches} activeStoreId={profile?.active_store_id} onChanged={() => void refresh()} />;
}
