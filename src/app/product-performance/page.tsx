"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowDownWideNarrow,
  BarChart3,
  Search,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { useApp } from "@/components/app-provider";
import { inr } from "@/components/shared";

type PerformanceRow = {
  store_id: string;
  store_name: string;
  product_id: string;
  product_name: string;
  company: string | null;
  barcode: string;
  category: "Medical" | "Fancy";
  stock: number;
  units_sold: number;
  revenue: number;
};
type SortMode = "revenue" | "units" | "slowest";

export default function ProductPerformancePage() {
  const { client, profile, branches, allBranches } = useApp();
  const [rows, setRows] = useState<PerformanceRow[]>([]);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [branchFilter, setBranchFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [search, setSearch] = useState("");
  const [sortMode, setSortMode] = useState<SortMode>("revenue");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!client || (profile?.role !== "owner" && profile?.role !== "admin"))
      return;
    let cancelled = false;
    setLoading(true);
    setError("");
    const targetStoreId =
      profile.role === "owner" && !allBranches
        ? profile.active_store_id || profile.store_id
        : branchFilter || null;
    void client
      .rpc("product_sales_performance", {
        from_date: fromDate || null,
        to_date: toDate || null,
        target_store_id: targetStoreId,
      })
      .then(({ data, error: queryError }) => {
        if (cancelled) return;
        if (queryError) {
          setError(queryError.message);
          setRows([]);
        } else {
          setRows((data || []) as PerformanceRow[]);
        }
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [client, profile, allBranches, fromDate, toDate, branchFilter]);

  const matchingRows = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    return rows
      .filter(
        (row) =>
          (!categoryFilter || row.category === categoryFilter) &&
          `${row.product_name} ${row.company || ""} ${row.barcode} ${row.store_name}`
            .toLowerCase()
            .includes(normalizedSearch),
      )
      .sort((a, b) => {
        if (sortMode === "units")
          return (
            Number(b.units_sold) - Number(a.units_sold) ||
            Number(b.revenue) - Number(a.revenue)
          );
        if (sortMode === "slowest")
          return (
            Number(a.units_sold) - Number(b.units_sold) ||
            Number(b.stock) - Number(a.stock)
          );
        return (
          Number(b.revenue) - Number(a.revenue) ||
          Number(b.units_sold) - Number(a.units_sold)
        );
      });
  }, [rows, categoryFilter, search, sortMode]);

  if (profile && profile.role !== "owner" && profile.role !== "admin") {
    return (
      <p className="rounded-2xl bg-white p-6 text-sm text-slate-500 dark:bg-slate-900">
        Product performance is available to owners and admins.
      </p>
    );
  }

  const grossRevenue = matchingRows.reduce(
    (sum, row) => sum + Number(row.revenue),
    0,
  );
  const unitsSold = matchingRows.reduce(
    (sum, row) => sum + Number(row.units_sold),
    0,
  );
  const noSalesInStock = matchingRows.filter(
    (row) => Number(row.units_sold) === 0 && Number(row.stock) > 0,
  ).length;
  const highestRevenue = Math.max(
    ...matchingRows.map((row) => Number(row.revenue)),
    0,
  );
  const branchFilterVisible =
    profile?.role === "admin" ||
    (profile?.role === "owner" && allBranches && branches.length > 1);

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm font-medium text-indigo-600 dark:text-indigo-300">
          Sales and inventory
        </p>
        <h1 className="mt-1 text-2xl font-bold">Product sales performance</h1>
        <p className="mt-1 text-sm text-slate-500">
          Rank products by units sold and revenue, then compare sales with
          current stock to find slow movers.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl bg-indigo-50 p-4 dark:bg-indigo-950/30">
          <div className="flex items-center gap-2 text-sm font-medium text-indigo-800 dark:text-indigo-200">
            <TrendingUp size={17} /> Product revenue
          </div>
          <p className="mt-2 text-2xl font-bold text-indigo-950 dark:text-indigo-100">
            {inr(grossRevenue)}
          </p>
        </div>
        <div className="rounded-2xl bg-emerald-50 p-4 dark:bg-emerald-950/30">
          <div className="flex items-center gap-2 text-sm font-medium text-emerald-800 dark:text-emerald-200">
            <BarChart3 size={17} /> Units sold
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-950 dark:text-emerald-100">
            {unitsSold.toLocaleString("en-IN")}
          </p>
        </div>
        <div className="rounded-2xl bg-amber-50 p-4 dark:bg-amber-950/30">
          <div className="flex items-center gap-2 text-sm font-medium text-amber-800 dark:text-amber-200">
            <TrendingDown size={17} /> In stock, no sales
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-950 dark:text-amber-100">
            {noSalesInStock}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-2xl p-2 dark:bg-slate-900/60">
        <label className="flex min-w-48 flex-1 items-center gap-2 rounded-xl bg-slate-100 px-3 dark:bg-slate-800">
          <Search size={16} className="text-slate-400" />
          <input
            aria-label="Search products"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search product, company, branch..."
            className="w-full bg-transparent py-2.5 text-sm outline-none"
          />
        </label>
        <select
          aria-label="Sort product performance"
          value={sortMode}
          onChange={(event) => setSortMode(event.target.value as SortMode)}
          className="rounded-xl bg-slate-100 px-3 py-2.5 text-sm dark:bg-slate-800"
        >
          <option value="revenue">Rank by revenue</option>
          <option value="units">Rank by units sold</option>
          <option value="slowest">Slowest sellers first</option>
        </select>
        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(event) => setCategoryFilter(event.target.value)}
          className="rounded-xl bg-slate-100 px-3 py-2.5 text-sm dark:bg-slate-800"
        >
          <option value="">All categories</option>
          <option value="Medical">Medical</option>
          <option value="Fancy">Fancy</option>
        </select>
        {branchFilterVisible && (
          <select
            aria-label="Filter by branch"
            value={branchFilter}
            onChange={(event) => setBranchFilter(event.target.value)}
            className="rounded-xl bg-slate-100 px-3 py-2.5 text-sm dark:bg-slate-800"
          >
            <option value="">All branches</option>
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name}
              </option>
            ))}
          </select>
        )}
        <label className="flex items-center gap-2 rounded-xl bg-slate-100 px-3 text-xs text-slate-500 dark:bg-slate-800">
          From
          <input
            aria-label="Sales from date"
            type="date"
            value={fromDate}
            max={toDate || undefined}
            onChange={(event) => setFromDate(event.target.value)}
            className="bg-transparent py-2.5 text-sm text-slate-700 dark:text-slate-200"
          />
        </label>
        <label className="flex items-center gap-2 rounded-xl bg-slate-100 px-3 text-xs text-slate-500 dark:bg-slate-800">
          To
          <input
            aria-label="Sales to date"
            type="date"
            value={toDate}
            min={fromDate || undefined}
            onChange={(event) => setToDate(event.target.value)}
            className="bg-transparent py-2.5 text-sm text-slate-700 dark:text-slate-200"
          />
        </label>
      </div>
      <p className="-mt-3 flex items-center gap-1.5 text-xs text-slate-500">
        <ArrowDownWideNarrow size={14} />
        {fromDate || toDate
          ? `Active invoices${fromDate ? ` from ${fromDate}` : ""}${toDate ? ` through ${toDate}` : ""}`
          : "All active invoice history"}
        . Slow sellers are marked when they have stock and sold two or fewer
        units in this period.
      </p>

      {error && (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-950/30 dark:text-rose-300"
        >
          {error}
        </p>
      )}
      <div className="overflow-auto rounded-2xl border border-indigo-200 bg-white shadow-sm dark:border-indigo-900 dark:bg-slate-900">
        <table className="w-full min-w-[880px] text-left text-sm">
          <thead className="bg-indigo-50 text-xs uppercase text-indigo-900 dark:bg-indigo-950/40 dark:text-indigo-200">
            <tr>
              {branchFilterVisible && <th className="p-4">Branch</th>}
              <th className="p-4">Product</th>
              <th className="p-4">Category</th>
              <th className="p-4">Units sold</th>
              <th className="p-4">Revenue</th>
              <th className="p-4">Current stock</th>
              <th className="p-4">Sales signal</th>
            </tr>
          </thead>
          <tbody>
            {matchingRows.map((row, index) => {
              const noSales = Number(row.units_sold) === 0;
              const slow =
                !noSales &&
                Number(row.units_sold) <= 2 &&
                Number(row.stock) > 0;
              const barWidth = highestRevenue
                ? `${Math.max(2, (Number(row.revenue) / highestRevenue) * 100)}%`
                : "0%";
              return (
                <tr
                  key={`${row.store_id}-${row.product_id}`}
                  className="border-t border-indigo-100 dark:border-slate-800"
                >
                  {branchFilterVisible && (
                    <td className="p-4">{row.store_name}</td>
                  )}
                  <td className="p-4">
                    <div className="flex items-center gap-3">
                      <span className="w-7 shrink-0 text-right text-xs font-semibold text-slate-400">
                        {index + 1}
                      </span>
                      <span className="min-w-44">
                        <span className="font-semibold">
                          {row.product_name}
                        </span>
                        <small className="block text-slate-500">
                          {row.company || row.barcode}
                        </small>
                        <span
                          aria-label={`${Number(row.revenue) ? Math.round((Number(row.revenue) / highestRevenue) * 100) : 0}% of top product revenue`}
                          className="mt-1 block h-1.5 max-w-48 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
                        >
                          <span
                            className="block h-full rounded-full bg-indigo-500"
                            style={{ width: barWidth }}
                          />
                        </span>
                      </span>
                    </div>
                  </td>
                  <td className="p-4">{row.category}</td>
                  <td className="p-4 font-semibold">
                    {Number(row.units_sold).toLocaleString("en-IN")}
                  </td>
                  <td className="p-4 font-semibold">
                    {inr(Number(row.revenue))}
                  </td>
                  <td className="p-4">
                    {Number(row.stock).toLocaleString("en-IN")}
                  </td>
                  <td className="p-4">
                    {noSales ? (
                      <span className="font-semibold text-rose-600">
                        No sales
                      </span>
                    ) : slow ? (
                      <span className="font-semibold text-amber-600">
                        Slow seller
                      </span>
                    ) : Number(row.stock) === 0 ? (
                      <span className="text-slate-500">Out of stock</span>
                    ) : (
                      <span className="text-emerald-700 dark:text-emerald-400">
                        Selling
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
            {!loading && !matchingRows.length && (
              <tr>
                <td
                  colSpan={branchFilterVisible ? 7 : 6}
                  className="p-6 text-center text-slate-500"
                >
                  No product sales match these filters.
                </td>
              </tr>
            )}
            {loading && (
              <tr>
                <td
                  colSpan={branchFilterVisible ? 7 : 6}
                  className="p-6 text-center text-slate-500"
                >
                  Loading product performance...
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
