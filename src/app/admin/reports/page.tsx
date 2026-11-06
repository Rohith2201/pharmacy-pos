"use client";

import { useEffect, useState } from "react";
import { useApp } from "@/components/app-provider";
import { AdminOnly } from "@/app/admin/admin-access";
import { AdminStoreSummary, inr } from "@/components/shared";

export default function AdminReportsPage() {
  const { client, profile } = useApp();
  const [stores, setStores] = useState<AdminStoreSummary[]>([]);
  useEffect(() => {
    if (!client || profile?.role !== "admin") return;
    const to = new Date();
    const from = new Date(to);
    from.setDate(to.getDate() - 30);
    void client.rpc("admin_store_summaries", { from_date: from.toISOString().slice(0, 10), to_date: to.toISOString().slice(0, 10) }).then(({ data }) => setStores(data || []));
  }, [client, profile?.role]);
  return <AdminOnly><div className="space-y-5"><div><p className="text-sm font-medium text-violet-600 dark:text-violet-300">Cross-branch performance · Last 30 days</p><h1 className="mt-1 text-2xl font-bold">Reports</h1></div><div className="overflow-auto rounded-2xl border border-violet-200 bg-white shadow-sm dark:border-violet-900 dark:bg-slate-900"><table className="w-full text-left text-sm"><thead className="bg-violet-50 text-xs uppercase text-violet-800 dark:bg-violet-950/40 dark:text-violet-200"><tr><th className="p-4">Branch</th><th className="p-4">Sales</th><th className="p-4">Bills</th><th className="p-4">Low stock</th></tr></thead><tbody>{stores.map((store) => <tr key={store.store_id} className="border-t border-violet-100 dark:border-slate-800"><td className="p-4 font-semibold">{store.store_name}</td><td className="p-4 font-semibold text-violet-700 dark:text-violet-300">{inr(Number(store.sales_total))}</td><td className="p-4">{store.bill_count}</td><td className={`p-4 font-semibold ${store.low_stock_count ? "text-red-600" : "text-emerald-600"}`}>{store.low_stock_count}</td></tr>)}</tbody></table></div></div></AdminOnly>;
}
