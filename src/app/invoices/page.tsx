"use client";

import { History } from "@/app/invoices/history";
import { useApp } from "@/components/app-provider";

export default function InvoicesPage() {
  const { invoices, refresh } = useApp();
  return <History invoices={invoices} onChanged={() => void refresh()} />;
}
