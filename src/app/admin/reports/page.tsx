"use client";

import { useEffect, useMemo, useState } from "react";
import { useApp } from "@/components/app-provider";
import { AdminOnly } from "@/app/admin/admin-access";
import { AdminStoreSummary, inr } from "@/components/shared";

export default function AdminReportsPage() {
  const { client, profile } = useApp();
  const [stores, setStores] = useState<AdminStoreSummary[]>([]);
  const [search, setSearch] = useState("");
  const [toDate, setToDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [fromDate, setFromDate] = useState(() => {
    const date = new Date();
    date.setDate(date.getDate() - 30);
    return date.toISOString().slice(0, 10);
  });
  useEffect(() => {
    if (!client || profile?.role !== "admin") return;
    void client
      .rpc("admin_store_summaries", { from_date: fromDate, to_date: toDate })
      .then(({ data }) => setStores(data || []));
  }, [client, profile?.role, fromDate, toDate]);
  const shownStores = useMemo(
    () =>
      stores.filter((store) =>
        store.store_name.toLowerCase().includes(search.toLowerCase()),
      ),
    [stores, search],
  );
  return (
    <AdminOnly>
      <div className="space-y-5">
        <div>
          <p className="text-sm font-medium text-violet-600 dark:text-violet-300">
            Cross-branch performance · {fromDate} to {toDate}
          </p>
          <h1 className="mt-1 text-2xl font-bold">Reports</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-white/70 p-2 dark:bg-slate-900/60">
          <input
            aria-label="Search branches"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search branch..."
            className="min-w-48 flex-1 rounded-xl bg-slate-100 px-4 py-2.5 text-sm dark:bg-slate-800"
          />
          <input
            aria-label="Report from date"
            type="date"
            value={fromDate}
            max={toDate || undefined}
            onChange={(e) => setFromDate(e.target.value)}
            className="rounded-xl bg-slate-100 px-3 py-2.5 text-sm dark:bg-slate-800"
          />
          <input
            aria-label="Report to date"
            type="date"
            value={toDate}
            min={fromDate || undefined}
            onChange={(e) => setToDate(e.target.value)}
            className="rounded-xl bg-slate-100 px-3 py-2.5 text-sm dark:bg-slate-800"
          />
        </div>
        <div className="overflow-auto rounded-2xl border border-violet-200 bg-white shadow-sm dark:border-violet-900 dark:bg-slate-900">
          <table className="w-full text-left text-sm">
            <thead className="bg-violet-50 text-xs uppercase text-violet-800 dark:bg-violet-950/40 dark:text-violet-200">
              <tr>
                <th className="p-4">Branch</th>
                <th className="p-4">Net sales</th>
                <th className="p-4">Bills</th>
                <th className="p-4">Low stock</th>
              </tr>
            </thead>
            <tbody>
              {shownStores.map((store) => (
                <tr
                  key={store.store_id}
                  className="border-t border-violet-100 dark:border-slate-800"
                >
                  <td className="p-4 font-semibold">{store.store_name}</td>
                  <td className="p-4 font-semibold text-violet-700 dark:text-violet-300">
                    <p>{inr(Number(store.sales_total))}</p>
                    {store.returns_total && Number(store.returns_total) > 0 ? (
                      <p className="text-[11px] font-normal text-slate-500">
                        Gross {inr(Number(store.gross_sales || store.sales_total))} ·{" "}
                        <span className="font-medium text-rose-600 dark:text-rose-400">
                          -{inr(Number(store.returns_total))}
                        </span>
                      </p>
                    ) : null}
                  </td>
                  <td className="p-4">{store.bill_count}</td>
                  <td
                    className={`p-4 font-semibold ${store.low_stock_count ? "text-red-600" : "text-emerald-600"}`}
                  >
                    {store.low_stock_count}
                  </td>
                </tr>
              ))}
              {!shownStores.length && (
                <tr>
                  <td className="p-6 text-slate-500" colSpan={4}>
                    No branches match these filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </AdminOnly>
  );
}
