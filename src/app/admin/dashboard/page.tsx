"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Building2,
  FileText,
  Package,
  TrendingUp,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useApp } from "@/components/app-provider";
import {
  AdminSalesHistoryPoint,
  AdminStoreSummary,
  inr,
  PaymentSummary,
} from "@/components/shared";

export default function AdminDashboardPage() {
  const { client, profile } = useApp();
  const [stores, setStores] = useState<AdminStoreSummary[]>([]);
  const [history, setHistory] = useState<AdminSalesHistoryPoint[]>([]);
  const [days, setDays] = useState(30);
  const [error, setError] = useState("");
  const [paymentSummary, setPaymentSummary] = useState<PaymentSummary[]>([]);

  useEffect(() => {
    if (!client || profile?.role !== "admin") return;
    const to = new Date();
    const from = new Date();
    from.setDate(to.getDate() - 30);
    void client
      .rpc("admin_store_summaries", {
        from_date: from.toISOString().slice(0, 10),
        to_date: to.toISOString().slice(0, 10),
      })
      .then(({ data, error: nextError }) => {
        if (nextError) setError(nextError.message);
        else setStores(data || []);
      });
  }, [client, profile?.role]);

  useEffect(() => {
    if (!client || profile?.role !== "admin") return;
    const to = new Date();
    const from = new Date();
    from.setDate(to.getDate() - days + 1);
    void client
      .rpc("admin_sales_history", {
        from_date: from.toISOString().slice(0, 10),
        to_date: to.toISOString().slice(0, 10),
      })
      .then(({ data, error: nextError }) => {
        if (nextError) setError(nextError.message);
        else setHistory((data || []) as AdminSalesHistoryPoint[]);
      });
  }, [client, profile?.role, days]);

  useEffect(() => {
    if (!client || profile?.role !== "admin") return;
    const to = new Date();
    const from = new Date();
    from.setDate(to.getDate() - days + 1);
    void client
      .rpc("admin_payment_summary", {
        from_date: from.toISOString().slice(0, 10),
        to_date: to.toISOString().slice(0, 10),
      })
      .then(({ data, error: nextError }) => {
        if (nextError) setError(nextError.message);
        else setPaymentSummary((data || []) as PaymentSummary[]);
      });
  }, [client, profile?.role, days]);

  const totals = stores.reduce(
    (result, store) => ({
      sales_total: result.sales_total + Number(store.sales_total || 0),
      gross_sales:
        result.gross_sales +
        Number(store.gross_sales ?? store.sales_total ?? 0),
      returns_total: result.returns_total + Number(store.returns_total || 0),
      bill_count: result.bill_count + Number(store.bill_count || 0),
      product_count: result.product_count + Number(store.product_count || 0),
      low_stock_count: result.low_stock_count + Number(store.low_stock_count || 0),
    }),
    {
      sales_total: 0,
      gross_sales: 0,
      returns_total: 0,
      bill_count: 0,
      product_count: 0,
      low_stock_count: 0,
    },
  );
  const historical = useMemo(
    () =>
      history.reduce(
        (result, point) => ({
          sales_total: result.sales_total + Number(point.sales_total),
          bill_count: result.bill_count + Number(point.bill_count),
        }),
        { sales_total: 0, bill_count: 0 },
      ),
    [history],
  );
  const bestDay = history.reduce<AdminSalesHistoryPoint | null>(
    (best, point) =>
      !best || Number(point.sales_total) > Number(best.sales_total)
        ? point
        : best,
    null,
  );
  const chartData = history.map((point) => ({
    ...point,
    label: new Date(`${point.sales_date}T00:00:00`).toLocaleDateString(
      "en-IN",
      { day: "numeric", month: "short" },
    ),
    sales_total: Number(point.sales_total),
    bill_count: Number(point.bill_count),
  }));

  if (profile?.role !== "admin") {
    return (
      <p className="rounded-2xl border bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
        Admin access required. This dashboard is restricted to administrators.
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-slate-500">All branches · Last 30 days</p>
        <h1 className="mt-1 text-2xl font-bold">Admin command center</h1>
      </div>
      {error && (
        <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-2xl border border-blue-200 bg-gradient-to-br from-blue-50 to-white p-5 dark:border-blue-900 dark:from-blue-950/40 dark:to-slate-900">
          <TrendingUp className="text-blue-600" size={20} />
          <p className="mt-4 text-sm text-blue-700 dark:text-blue-300">
            Combined net sales
          </p>
          <p className="mt-1 text-2xl font-bold">{inr(totals.sales_total)}</p>
          {totals.returns_total > 0 && (
            <p className="mt-1 text-[11px] text-slate-500">
              Gross {inr(totals.gross_sales)} ·{" "}
              <span className="font-medium text-rose-600 dark:text-rose-400">
                Returns -{inr(totals.returns_total)}
              </span>
            </p>
          )}
        </div>
        <div className="rounded-2xl border border-violet-200 bg-gradient-to-br from-violet-50 to-white p-5 dark:border-violet-900 dark:from-violet-950/40 dark:to-slate-900">
          <Building2 className="text-violet-600" size={20} />
          <p className="mt-4 text-sm text-violet-700 dark:text-violet-300">
            Branches
          </p>
          <p className="mt-1 text-2xl font-bold">{stores.length}</p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-white p-5 dark:border-emerald-900 dark:from-emerald-950/40 dark:to-slate-900">
          <Package className="text-emerald-600" size={20} />
          <p className="mt-4 text-sm text-emerald-700 dark:text-emerald-300">
            Products
          </p>
          <p className="mt-1 text-2xl font-bold">{totals.product_count}</p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 to-white p-5 dark:border-amber-900 dark:from-amber-950/40 dark:to-slate-900">
          <FileText className="text-amber-600" size={20} />
          <p className="mt-4 text-sm text-amber-700 dark:text-amber-300">
            Bills
          </p>
          <p className="mt-1 text-2xl font-bold">{totals.bill_count}</p>
        </div>
        <div className="rounded-2xl border border-red-200 bg-gradient-to-br from-red-50 to-white p-5 dark:border-red-900 dark:from-red-950/40 dark:to-slate-900">
          <AlertTriangle className="text-red-600" size={20} />
          <p className="mt-4 text-sm text-red-700 dark:text-red-300">
            Low stock
          </p>
          <p className="mt-1 text-2xl font-bold">{totals.low_stock_count}</p>
        </div>
      </div>
      <div className="rounded-2xl border bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <BarChart3 size={19} className="text-blue-600" />
              <h2 className="font-semibold">Historical sales</h2>
            </div>
            <p className="mt-1 text-sm text-slate-500">
              All branches · Daily active sales
            </p>
          </div>
          <div className="flex rounded-lg border p-1 dark:border-slate-700">
            {[7, 30, 90].map((option) => (
              <button
                key={option}
                onClick={() => setDays(option)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium ${days === option ? "bg-blue-600 text-white" : "text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"}`}
              >
                {option} days
              </button>
            ))}
          </div>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-950">
            <p className="text-xs text-slate-500">Period sales</p>
            <p className="mt-1 font-semibold">{inr(historical.sales_total)}</p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-950">
            <p className="text-xs text-slate-500">Period bills</p>
            <p className="mt-1 font-semibold">{historical.bill_count}</p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-950">
            <p className="text-xs text-slate-500">Average per day</p>
            <p className="mt-1 font-semibold">
              {inr(historical.sales_total / Math.max(days, 1))}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-950">
            <p className="text-xs text-slate-500">Best day</p>
            <p className="mt-1 font-semibold">
              {bestDay
                ? `${inr(Number(bestDay.sales_total))} · ${new Date(`${bestDay.sales_date}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`
                : "No sales"}
            </p>
          </div>
        </div>
        <div className="mt-5 h-72">
          {chartData.length ? (
            <ResponsiveContainer>
              <AreaChart data={chartData}>
                <CartesianGrid
                  vertical={false}
                  stroke="#e2e8f0"
                  strokeDasharray="3 3"
                />
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  minTickGap={24}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(value) => `₹${value}`}
                />
                <Tooltip formatter={(value) => inr(Number(value))} />
                <Area
                  type="monotone"
                  dataKey="sales_total"
                  stroke="#2563eb"
                  fill="#dbeafe"
                  strokeWidth={3}
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="grid h-full place-items-center text-sm text-slate-500">
              No sales data for this period.
            </div>
          )}
        </div>
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <div className="rounded-2xl border border-violet-200 bg-white p-5 dark:border-violet-900 dark:bg-slate-900">
          <h2 className="font-semibold">Payment type breakdown</h2>
          <p className="text-sm text-slate-500">
            All branches · Selected period
          </p>
          <div className="grid gap-4 md:grid-cols-[190px_1fr] md:items-center">
            <div className="h-48">
              <ResponsiveContainer>
                <PieChart>
                  <Pie
                    data={paymentSummary}
                    innerRadius={52}
                    outerRadius={74}
                    dataKey="sales_total"
                    nameKey="payment_mode"
                    strokeWidth={0}
                  >
                    <Cell fill="#2563eb" />
                    <Cell fill="#8b5cf6" />
                    <Cell fill="#10b981" />
                  </Pie>
                  <Tooltip formatter={(value) => inr(Number(value))} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-2 text-sm">
              {paymentSummary.map((item, index) => (
                <div
                  key={item.payment_mode}
                  className="flex items-center justify-between"
                >
                  <span>
                    <span
                      className="mr-2 inline-block h-2.5 w-2.5 rounded-full"
                      style={{
                        backgroundColor: ["#2563eb", "#8b5cf6", "#10b981"][
                          index % 3
                        ],
                      }}
                    />
                    {item.payment_mode}
                  </span>
                  <b>{inr(Number(item.sales_total))}</b>
                </div>
              ))}
              {!paymentSummary.length && (
                <p className="text-slate-500">
                  No payment data for this period.
                </p>
              )}
            </div>
          </div>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm dark:border-emerald-900 dark:bg-slate-900">
          <h2 className="font-semibold">Sales by payment type</h2>
          <p className="text-sm text-slate-500">
            Compare revenue across all branches
          </p>
          <div className="mt-4 h-48">
            {paymentSummary.length ? (
              <ResponsiveContainer>
                <BarChart
                  data={paymentSummary}
                  layout="vertical"
                  margin={{ left: 8, right: 12 }}
                >
                  <CartesianGrid horizontal={false} stroke="#e2e8f0" />
                  <XAxis
                    type="number"
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(value) => `₹${value}`}
                  />
                  <YAxis
                    type="category"
                    dataKey="payment_mode"
                    axisLine={false}
                    tickLine={false}
                    width={48}
                  />
                  <Tooltip formatter={(value) => inr(Number(value))} />
                  <Bar
                    dataKey="sales_total"
                    fill="#10b981"
                    radius={[0, 5, 5, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="grid h-full place-items-center text-sm text-slate-500">
                No payment data for this period.
              </div>
            )}
          </div>
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {stores.map((store) => (
          <Link
            key={store.store_id}
            href={`/admin/branch/${store.store_id}`}
            className="rounded-2xl border bg-white p-5 transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-lg dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="font-semibold">{store.store_name}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {store.product_count} products · {store.bill_count} bills
                </p>
              </div>
              <ArrowRight size={17} className="text-slate-400" />
            </div>
            <p className="mt-6 text-2xl font-bold">
              {inr(Number(store.sales_total))}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {store.returns_total && Number(store.returns_total) > 0 ? (
                <span>
                  Gross {inr(Number(store.gross_sales || store.sales_total))} ·{" "}
                  <span className="font-medium text-rose-600 dark:text-rose-400">
                    -{inr(Number(store.returns_total))}
                  </span>
                </span>
              ) : (
                "Net sales in the last 30 days"
              )}
            </p>
          </Link>
        ))}
      </div>
    </div>
  );
}
