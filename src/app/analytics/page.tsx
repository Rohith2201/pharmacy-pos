"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
} from "recharts";
import {
  BarChart3,
  IndianRupee,
  Receipt,
  TrendingUp,
  Calendar,
  Building2,
  RefreshCw,
} from "lucide-react";
import { inr } from "@/components/shared";
import { useApp } from "@/components/app-provider";
import { createSupabaseBrowserClient } from "@/lib/supabase";

type InvoiceRecord = {
  id: string;
  invoice_no: string;
  total: number;
  store_credit_applied: number;
  payment_mode: string;
  status: string;
  created_at: string;
  store_id: string;
  stores?: { name: string } | { name: string }[] | null;
};

const PAYMENT_COLORS: Record<string, string> = {
  Cash: "#10b981",
  UPI: "#3b82f6",
  Card: "#8b5cf6",
  Credit: "#f59e0b",
  "Store Credit": "#f59e0b",
};

export default function AnalyticsPage() {
  const { profile, branches, allBranches } = useApp();
  const client = useMemo(() => createSupabaseBrowserClient(), []);
  const isAdmin = profile?.role === "admin";
  const [loading, setLoading] = useState(true);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [branchFilter, setBranchFilter] = useState("");
  const [fromDate, setFromDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().slice(0, 10);
  });
  const [toDate, setToDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );

  const fetchData = useCallback(() => {
    if (!client || !profile) return;
    setLoading(true);

    async function run() {
      let query = client!
        .from("invoices")
        .select(
          "id, invoice_no, total, store_credit_applied, payment_mode, status, created_at, store_id, stores(name)",
        )
        .eq("status", "active")
        .order("created_at", { ascending: true });

      if (!isAdmin) {
        const storeIds = branches.map((b) => b.id);
        if (!allBranches && profile!.active_store_id) {
          query = query.eq("store_id", profile!.active_store_id);
        } else if (storeIds.length > 0) {
          query = query.in("store_id", storeIds);
        }
      }

      if (fromDate) {
        query = query.gte("created_at", `${fromDate}T00:00:00.000Z`);
      }
      if (toDate) {
        query = query.lte("created_at", `${toDate}T23:59:59.999Z`);
      }

      const { data, error } = await query;
      if (error) {
        console.error("Failed to fetch analytics invoices:", error.message);
        setInvoices([]);
      } else {
        setInvoices((data ?? []) as unknown as InvoiceRecord[]);
      }
      setLoading(false);
    }

    void run();
  }, [client, profile, isAdmin, branches, allBranches, fromDate, toDate]);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        fetchData();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [fetchData]);

  const filtered = invoices.filter((i) => {
    if (branchFilter && i.store_id !== branchFilter) return false;
    return true;
  });

  // Key Totals
  const totalRevenue = filtered.reduce((acc, i) => acc + (i.total || 0), 0);
  const totalBills = filtered.length;
  const avgBill = totalBills > 0 ? Math.round(totalRevenue / totalBills) : 0;

  // Daily Sales Trends
  const dayMap = new Map<
    string,
    { date: string; revenue: number; bills: number }
  >();
  for (const inv of filtered) {
    const day = inv.created_at.slice(0, 10);
    if (!dayMap.has(day)) {
      dayMap.set(day, { date: day, revenue: 0, bills: 0 });
    }
    const d = dayMap.get(day)!;
    d.revenue += inv.total || 0;
    d.bills += 1;
  }
  const trendData = Array.from(dayMap.values()).map((d) => ({
    ...d,
    label: new Date(d.date).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
    }),
  }));

  // Payment Mode Breakdown
  const paymentMap = new Map<
    string,
    { name: string; value: number; count: number }
  >();
  for (const inv of filtered) {
    const creditApplied = Number(inv.store_credit_applied || 0);
    const paidBySelectedMode = Math.max(0, Number(inv.total || 0) - creditApplied);
    const tenders = [
      ...(paidBySelectedMode > 0
        ? [{ mode: inv.payment_mode || "Other", amount: paidBySelectedMode }]
        : []),
      ...(creditApplied > 0
        ? [{ mode: "Store Credit", amount: creditApplied }]
        : []),
    ];
    for (const { mode, amount } of tenders) {
      if (!paymentMap.has(mode)) {
        paymentMap.set(mode, { name: mode, value: 0, count: 0 });
      }
      const p = paymentMap.get(mode)!;
      p.value += amount;
      p.count += 1;
    }
  }
  const paymentData = Array.from(paymentMap.values()).sort(
    (a, b) => b.value - a.value,
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="grid h-10 w-10 place-items-center rounded-2xl bg-indigo-100 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-400">
              <BarChart3 size={22} />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">
                Sales Analytics
              </h1>
              <p className="text-sm text-slate-500">
                Revenue trends, payment channel breakdown, and sales velocity.
              </p>
            </div>
          </div>
        </div>
        <button
          onClick={fetchData}
          disabled={loading}
          className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-600 shadow-sm transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
        >
          <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-blue-100 bg-blue-50/70 p-5 dark:border-blue-900/40 dark:bg-blue-950/20">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-blue-100 dark:bg-blue-900/40">
              <IndianRupee
                size={18}
                className="text-blue-600 dark:text-blue-400"
              />
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-blue-600 dark:text-blue-400">
                Total Net Sales
              </p>
              <p className="text-2xl font-bold text-blue-950 dark:text-blue-100">
                {loading ? "—" : inr(totalRevenue)}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-100 bg-emerald-50/70 p-5 dark:border-emerald-900/40 dark:bg-emerald-950/20">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-100 dark:bg-emerald-900/40">
              <Receipt
                size={18}
                className="text-emerald-600 dark:text-emerald-400"
              />
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
                Invoices Generated
              </p>
              <p className="text-2xl font-bold text-emerald-950 dark:text-emerald-100">
                {loading ? "—" : totalBills}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-purple-100 bg-purple-50/70 p-5 dark:border-purple-900/40 dark:bg-purple-950/20">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-purple-100 dark:bg-purple-900/40">
              <TrendingUp
                size={18}
                className="text-purple-600 dark:text-purple-400"
              />
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-purple-600 dark:text-purple-400">
                Average Basket Value
              </p>
              <p className="text-2xl font-bold text-purple-950 dark:text-purple-100">
                {loading ? "—" : inr(avgBill)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Date & Branch Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2">
          <Calendar size={14} className="text-slate-400" />
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          />
          <span className="text-xs text-slate-400">to</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          />
        </div>

        {(isAdmin || (branches.length > 1 && allBranches)) && (
          <div className="flex items-center gap-2">
            <Building2 size={14} className="text-slate-400" />
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="">All branches</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Charts Grid */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Sales Trend Line Chart (2 cols) */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
          <p className="mb-4 text-sm font-semibold text-slate-800 dark:text-slate-200">
            Daily Revenue Trend
          </p>
          {trendData.length === 0 ? (
            <div className="flex h-56 items-center justify-center text-xs text-slate-400">
              No sales data for selected period.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={trendData}>
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `₹${v}`}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: 12,
                    fontSize: 12,
                    border: "1px solid #e2e8f0",
                  }}
                  formatter={(v) => [inr(Number(v)), "Revenue"]}
                />
                <Line
                  type="monotone"
                  dataKey="revenue"
                  stroke="#3b82f6"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: "#3b82f6" }}
                  activeDot={{ r: 6 }}
                />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Payment Methods (1 col) */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="mb-4 text-sm font-semibold text-slate-800 dark:text-slate-200">
            Payment Mode Distribution
          </p>
          {paymentData.length === 0 ? (
            <div className="flex h-56 items-center justify-center text-xs text-slate-400">
              No payment data.
            </div>
          ) : (
            <div>
              <ResponsiveContainer width="100%" height={160}>
                <PieChart>
                  <Pie
                    data={paymentData}
                    innerRadius={45}
                    outerRadius={65}
                    paddingAngle={4}
                    dataKey="value"
                  >
                    {paymentData.map((entry) => (
                      <Cell
                        key={entry.name}
                        fill={PAYMENT_COLORS[entry.name] || "#64748b"}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      borderRadius: 12,
                      fontSize: 12,
                      border: "1px solid #e2e8f0",
                    }}
                    formatter={(v) => [inr(Number(v)), "Revenue"]}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="mt-2 space-y-2">
                {paymentData.map((item) => {
                  const pct =
                    totalRevenue > 0
                      ? Math.round((item.value / totalRevenue) * 100)
                      : 0;
                  return (
                    <div
                      key={item.name}
                      className="flex items-center justify-between text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{
                            backgroundColor:
                              PAYMENT_COLORS[item.name] || "#64748b",
                          }}
                        />
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {item.name}
                        </span>
                      </div>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {inr(item.value)} ({pct}%)
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
