"use client";

import {
  CircleDollarSign,
  FileText,
  Package,
  ShoppingCart,
} from "lucide-react";
import Link from "next/link";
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
import {
  BranchSummary,
  Invoice,
  PaymentSummary,
  Product,
  Summary,
  inr,
} from "@/components/shared";
import { Stat } from "@/app/dashboard/stat";

export function Dashboard({
  summary,
  branchSummaries,
  invoices,
  products,
  ownerName,
  paymentSummary,
  allBranches,
}: {
  summary: Summary;
  branchSummaries: BranchSummary[];
  invoices: Invoice[];
  products: Product[];
  ownerName?: string | null;
  paymentSummary?: PaymentSummary[];
  allBranches: boolean;
}) {
  const payments = paymentSummary ?? [];
  const low = products.filter((p) => p.stock <= (p.low_stock_threshold ?? 5));
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const expiringSoon = products
    .filter((product) => product.expiry_date && product.stock > 0)
    .map((product) => ({
      ...product,
      daysLeft: Math.ceil(
        (new Date(`${product.expiry_date}T00:00:00`).getTime() - today.getTime()) /
          86_400_000,
      ),
    }))
    .filter((product) => product.daysLeft <= 90)
    .sort((a, b) => a.daysLeft - b.daysLeft);
  const chart = invoices
    .slice(0, 7)
    .reverse()
    .map((i) => ({
      day: `${new Date(i.created_at).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
      })}${allBranches && i.store_name ? ` · ${i.store_name}` : ""}`,
      value: Number(i.total),
    }));
  const category = [
    {
      name: "Medical",
      value: products.filter((p) => p.category === "Medical").length,
    },
    {
      name: "Fancy",
      value: products.filter((p) => p.category === "Fancy").length,
    },
  ];
  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">
            Good morning, {ownerName || "there"} 👋
          </h1>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            Live
          </span>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          title={allBranches ? "Combined net sales" : "Selected net sales"}
          value={inr(summary.sales_total)}
          subtitle={
            summary.returns_total && Number(summary.returns_total) > 0 ? (
              <span className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span>
                  Gross:{" "}
                  {inr(Number(summary.gross_sales || summary.sales_total))}
                </span>
                <span className="text-slate-300 dark:text-slate-600">·</span>
                <span className="font-medium text-rose-600 dark:text-rose-400">
                  Returns: -{inr(Number(summary.returns_total))}
                </span>
              </span>
            ) : undefined
          }
          icon={CircleDollarSign}
          tone="bg-blue-50 text-blue-600"
        />
        <Stat
          title="Bills"
          value={String(summary.bill_count)}
          icon={FileText}
          tone="bg-violet-50 text-violet-600"
        />
        <Stat
          title="Average bill"
          value={inr(summary.average_bill)}
          icon={ShoppingCart}
          tone="bg-amber-50 text-amber-600"
        />
        <Stat
          title="Low stock"
          value={String(low.length)}
          icon={Package}
          tone="bg-red-50 text-red-600"
        />
      </div>
      <div className="grid gap-5 xl:grid-cols-[1.7fr_1fr]">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="font-semibold">Recent sales</h2>
          <p className="mb-5 text-sm text-slate-500">
            {allBranches
              ? "Recent invoices across all branches"
              : "Fetched from active invoices"}
          </p>
          <div className="h-64">
            {chart.length ? (
              <ResponsiveContainer>
                <AreaChart data={chart}>
                  <CartesianGrid
                    vertical={false}
                    stroke="#e2e8f0"
                    strokeDasharray="3 3"
                  />
                  <XAxis dataKey="day" axisLine={false} tickLine={false} />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `₹${v}`}
                  />
                  <Tooltip formatter={(v) => inr(Number(v))} />
                  <Area
                    type="monotone"
                    dataKey="value"
                    stroke="#2563eb"
                    fill="#dbeafe"
                    strokeWidth={3}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="grid h-full place-items-center text-sm text-slate-500">
                No invoice data for this period.
              </div>
            )}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="font-semibold">Catalogue split</h2>
          <p className="text-sm text-slate-500">Current active products</p>
          <div className="h-52">
            <ResponsiveContainer>
              <PieChart>
                <Pie
                  data={category}
                  innerRadius={58}
                  outerRadius={80}
                  dataKey="value"
                  strokeWidth={0}
                >
                  <Cell fill="#2563eb" />
                  <Cell fill="#a855f7" />
                </Pie>
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex justify-center gap-5 text-sm">
            <span>🔵 Medical {category[0].value}</span>
            <span>🟣 Fancy {category[1].value}</span>
          </div>
        </div>
      </div>
      {allBranches && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div>
            <h2 className="font-semibold">Branch comparison</h2>
            <p className="text-sm text-slate-500">
              Sales, bills, and inventory for the last 30 days
            </p>
          </div>
          <div className="h-72">
            {branchSummaries.length ? (
              <ResponsiveContainer>
                <BarChart
                  data={branchSummaries}
                  margin={{ top: 8, right: 12, left: 4, bottom: 8 }}
                >
                  <CartesianGrid
                    vertical={false}
                    stroke="#e2e8f0"
                    strokeDasharray="3 3"
                  />
                  <XAxis
                    dataKey="store_name"
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(value) => `₹${value}`}
                  />
                  <Tooltip formatter={(value) => inr(Number(value))} />
                  <Bar
                    dataKey="sales_total"
                    name="Sales"
                    fill="#2563eb"
                    radius={[5, 5, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="grid h-full place-items-center text-sm text-slate-500">
                No branch sales data for this period.
              </div>
            )}
          </div>
          <div className="overflow-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-2 pr-4">Branch</th>
                  <th className="py-2 pr-4">Net sales</th>
                  <th className="py-2 pr-4">Bills</th>
                  <th className="py-2 pr-4">Avg. bill</th>
                  <th className="py-2 pr-4">Products</th>
                  <th className="py-2">Low stock</th>
                </tr>
              </thead>
              <tbody>
                {branchSummaries.map((branch) => (
                  <tr
                    key={branch.store_id}
                    className="border-t dark:border-slate-800"
                  >
                    <td className="py-3 pr-4 font-medium">
                      {branch.store_name}
                    </td>
                    <td className="py-3 pr-4">
                      <p className="font-semibold">
                        {inr(Number(branch.sales_total))}
                      </p>
                      {branch.returns_total &&
                      Number(branch.returns_total) > 0 ? (
                        <p className="text-[11px] text-slate-400">
                          Gross{" "}
                          {inr(
                            Number(branch.gross_sales || branch.sales_total),
                          )}{" "}
                          ·{" "}
                          <span className="text-rose-600 dark:text-rose-400">
                            -{inr(Number(branch.returns_total))}
                          </span>
                        </p>
                      ) : null}
                    </td>
                    <td className="py-3 pr-4">{branch.bill_count}</td>
                    <td className="py-3 pr-4">
                      {inr(Number(branch.average_bill))}
                    </td>
                    <td className="py-3 pr-4">{branch.product_count}</td>
                    <td className="py-3">{branch.low_stock_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <div className="grid gap-5 xl:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="font-semibold">Payment type breakdown</h2>
          <p className="text-sm text-slate-500">
            Active sales from the last 30 days
          </p>
          <div className="grid gap-4 md:grid-cols-[190px_1fr] md:items-center">
            <div className="h-48">
              <ResponsiveContainer>
                <PieChart>
                  <Pie
                    data={payments}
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
              {payments.map((item, index) => (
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
              {!payments.length && (
                <p className="text-slate-500">
                  No payment data for this period.
                </p>
              )}
            </div>
          </div>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-white p-5 shadow-sm dark:border-amber-900 dark:bg-slate-900">
          <h2 className="font-semibold">Sales by payment type</h2>
          <p className="text-sm text-slate-500">
            Compare revenue across payment methods
          </p>
          <div className="mt-4 h-48">
            {payments.length ? (
              <ResponsiveContainer>
                <BarChart
                  data={payments}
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
                    fill="#f59e0b"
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
      <div className="grid gap-5 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900 xl:col-span-2">
          <h2 className="border-b border-slate-100 p-5 font-semibold dark:border-slate-800">
            Recent invoices
          </h2>
          {invoices.slice(0, 5).map((i) => (
            <div
              key={i.id}
              className="flex justify-between border-b border-slate-100 px-5 py-4 last:border-0 dark:border-slate-800"
            >
              <div>
                <b className="text-sm">{i.invoice_no}</b>
                <p className="text-xs text-slate-500">
                  {i.customer_name || "Walk-in customer"} · {i.payment_mode}
                </p>
              </div>
              <b>{inr(Number(i.total))}</b>
            </div>
          ))}
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-100 p-5 dark:border-slate-800">
            <h2 className="font-semibold">Low stock alerts ({low.length})</h2>
            <Link href="/reorder" className="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400">Reorder</Link>
          </div>
          {low.length ? (
            low.slice(0, 5).map((p) => (
              <div
                key={p.id}
                className="flex justify-between border-b border-slate-100 px-5 py-4 last:border-0 dark:border-slate-800"
              >
                <span className="text-sm">{p.name}</span>
                <b className="text-sm text-red-600">{p.stock} / {p.low_stock_threshold ?? 5}</b>
              </div>
            ))
          ) : (
            <p className="p-5 text-sm text-slate-500">
              All products have healthy stock.
            </p>
          )}
        </div>
        <div className="rounded-2xl border border-amber-200 bg-white shadow-sm dark:border-amber-900 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-amber-100 p-5 dark:border-amber-900/50">
            <h2 className="font-semibold">Expiry alerts ({expiringSoon.length})</h2>
            <Link href="/expiry-tracking" className="text-xs font-semibold text-amber-700 hover:underline dark:text-amber-300">Review</Link>
          </div>
          {expiringSoon.length ? (
            expiringSoon.slice(0, 5).map((product) => (
              <div key={product.id} className="flex justify-between gap-2 border-b border-amber-50 px-5 py-3 last:border-0 dark:border-slate-800">
                <span className="truncate text-sm">{product.name}</span>
                <b className={`shrink-0 text-xs ${product.daysLeft < 0 ? "text-rose-600" : "text-amber-700 dark:text-amber-300"}`}>
                  {product.daysLeft < 0 ? `${Math.abs(product.daysLeft)}d overdue` : `${product.daysLeft}d`}
                </b>
              </div>
            ))
          ) : (
            <p className="p-5 text-sm text-slate-500">No stocked items expire within 90 days.</p>
          )}
        </div>
      </div>
    </div>
  );
}
