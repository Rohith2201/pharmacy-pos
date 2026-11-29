"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
  LineChart,
  Line,
} from "recharts";
import {
  Stethoscope,
  ArrowLeft,
  IndianRupee,
  Receipt,
  TrendingUp,
  Package,
  Calendar,
  Building2,
  RefreshCw,
  Search,
  Pill,
  Lock,
} from "lucide-react";
import { inr } from "@/components/shared";
import { useApp } from "@/components/app-provider";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import { useRecordsPagination } from "@/components/records-pagination";
import { doctorToSlug, normalizeDoctorName } from "../doctor-utils";

type InvoiceItem = {
  id?: string;
  product_name: string;
  quantity: number;
  price: number;
  line_total: number;
};

type DoctorInvoice = {
  id: string;
  invoice_no: string;
  customer_name: string | null;
  prescribed_by: string | null;
  total: number;
  created_at: string;
  store_id: string;
  store_name: string;
  items: InvoiceItem[];
};

type MedicineStat = {
  name: string;
  quantity: number;
  revenue: number;
};

export default function DoctorDetailPage() {
  const params = useParams();
  const slugParam = typeof params?.slug === "string" ? params.slug : "";
  const { profile, branches, allBranches } = useApp();
  const client = useMemo(() => createSupabaseBrowserClient(), []);
  const isAdmin = profile?.role === "admin";

  const [loading, setLoading] = useState(true);
  const [invoices, setInvoices] = useState<DoctorInvoice[]>([]);
  const [doctorName, setDoctorName] = useState("");
  const [medicineSearch, setMedicineSearch] = useState("");
  const [branchFilter, setBranchFilter] = useState("");
  const [fromDate, setFromDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 90);
    return d.toISOString().slice(0, 10);
  });
  const [toDate, setToDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );

  const fetchData = useCallback(() => {
    if (!client || !profile || !slugParam) return;
    setLoading(true);

    async function run() {
      let query = client!
        .from("invoices")
        .select(
          "id, invoice_no, customer_name, prescribed_by, total, created_at, store_id, stores(name), invoice_items(id, product_name, quantity, price, line_total)",
        )
        .eq("status", "active")
        .not("prescribed_by", "is", null)
        .order("created_at", { ascending: false });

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
        console.error("Failed to fetch doctor detail:", error.message);
        setInvoices([]);
        setLoading(false);
        return;
      }

      type SupaRow = {
        id: string;
        invoice_no: string;
        customer_name: string | null;
        prescribed_by: string | null;
        total: number;
        created_at: string;
        store_id: string;
        stores: { name: string } | { name: string }[] | null;
        invoice_items?: InvoiceItem[];
      };

      const rows = (data ?? []) as unknown as SupaRow[];

      // Filter rows belonging to this doctor slug
      let matchedDoctorDisplayName = "";
      const matchedInvoices: DoctorInvoice[] = [];

      for (const row of rows) {
        if (!row.prescribed_by) continue;
        const norm = normalizeDoctorName(row.prescribed_by);
        const s = doctorToSlug(norm);
        if (s === slugParam) {
          if (!matchedDoctorDisplayName) matchedDoctorDisplayName = norm;
          const storeObj = Array.isArray(row.stores)
            ? row.stores[0]
            : row.stores;
          matchedInvoices.push({
            id: row.id,
            invoice_no: row.invoice_no,
            customer_name: row.customer_name,
            prescribed_by: norm,
            total: row.total,
            created_at: row.created_at,
            store_id: row.store_id,
            store_name:
              storeObj?.name ||
              branches.find((b) => b.id === row.store_id)?.name ||
              "Store",
            items: row.invoice_items || [],
          });
        }
      }

      setDoctorName(
        matchedDoctorDisplayName ||
          slugParam
            .split("-")
            .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
            .join(" "),
      );
      setInvoices(matchedInvoices);
      setLoading(false);
    }

    void run();
  }, [client, profile, isAdmin, branches, allBranches, slugParam, fromDate, toDate]);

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

  const filteredInvoices = invoices.filter((inv) => {
    if (branchFilter && inv.store_id !== branchFilter) return false;
    return true;
  });

  // Calculate doctor metrics
  const totalRevenue = filteredInvoices.reduce(
    (acc, inv) => acc + (inv.total || 0),
    0,
  );
  const totalPrescriptions = filteredInvoices.length;
  const avgBill =
    totalPrescriptions > 0 ? Math.round(totalRevenue / totalPrescriptions) : 0;

  // Medicine aggregates
  const medMap = new Map<string, MedicineStat>();
  let totalUnitsDispensed = 0;

  for (const inv of filteredInvoices) {
    for (const item of inv.items) {
      const name = item.product_name.trim();
      totalUnitsDispensed += item.quantity || 1;
      if (!medMap.has(name)) {
        medMap.set(name, { name, quantity: 0, revenue: 0 });
      }
      const m = medMap.get(name)!;
      m.quantity += item.quantity || 1;
      m.revenue += item.line_total || 0;
    }
  }

  const allMedicines = Array.from(medMap.values()).sort(
    (a, b) => b.quantity - a.quantity,
  );

  const filteredMedicines = allMedicines.filter((m) =>
    m.name.toLowerCase().includes(medicineSearch.trim().toLowerCase()),
  );
  const medicinePagination = useRecordsPagination(filteredMedicines);
  const invoicePagination = useRecordsPagination(filteredInvoices);

  // Role guard stays after hooks so the page never changes its hook order.
  if (profile && profile.role !== "owner" && profile.role !== "admin") {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 text-center">
        <div className="grid h-16 w-16 place-items-center rounded-2xl bg-rose-100 dark:bg-rose-950/40">
          <Lock size={28} className="text-rose-600 dark:text-rose-400" />
        </div>
        <div>
          <p className="text-lg font-semibold text-rose-700 dark:text-rose-300">
            Access Restricted
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Doctor insights are only available to owners and administrators.
          </p>
        </div>
      </div>
    );
  }

  // Time trend data (group by date)
  const timeMap = new Map<string, { date: string; revenue: number; count: number }>();
  for (const inv of filteredInvoices) {
    const day = inv.created_at.slice(0, 10);
    if (!timeMap.has(day)) {
      timeMap.set(day, { date: day, revenue: 0, count: 0 });
    }
    const t = timeMap.get(day)!;
    t.revenue += inv.total || 0;
    t.count += 1;
  }
  const trendData = Array.from(timeMap.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((t) => ({
      ...t,
      label: new Date(t.date).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
      }),
    }));

  const top5Medicines = allMedicines.slice(0, 5).map((m) => ({
    name: m.name.length > 15 ? m.name.slice(0, 15) + "…" : m.name,
    fullName: m.name,
    quantity: m.quantity,
    revenue: m.revenue,
  }));

  return (
    <div className="space-y-6">
      {/* Back button & Doctor Header */}
      <div>
        <Link
          href="/doctor"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-blue-600 dark:hover:text-blue-400"
        >
          <ArrowLeft size={14} /> Back to All Doctors
        </Link>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="grid h-12 w-12 place-items-center rounded-2xl bg-blue-100 text-blue-600 dark:bg-blue-950 dark:text-blue-400">
              <Stethoscope size={26} />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">
                {doctorName || "Doctor Profile"}
              </h1>
              <p className="text-xs text-slate-500">
                Prescription statistics, revenue metrics, and medicine history
              </p>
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
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-emerald-100 bg-emerald-50/70 p-5 dark:border-emerald-900/40 dark:bg-emerald-950/20">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-100 dark:bg-emerald-900/40">
              <IndianRupee
                size={18}
                className="text-emerald-600 dark:text-emerald-400"
              />
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
                Revenue Generated
              </p>
              <p className="text-2xl font-bold text-emerald-950 dark:text-emerald-100">
                {loading ? "—" : inr(totalRevenue)}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-blue-100 bg-blue-50/70 p-5 dark:border-blue-900/40 dark:bg-blue-950/20">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-blue-100 dark:bg-blue-900/40">
              <Receipt size={18} className="text-blue-600 dark:text-blue-400" />
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-blue-600 dark:text-blue-400">
                Prescriptions Count
              </p>
              <p className="text-2xl font-bold text-blue-950 dark:text-blue-100">
                {loading ? "—" : totalPrescriptions}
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
                Avg Bill Value
              </p>
              <p className="text-2xl font-bold text-purple-950 dark:text-purple-100">
                {loading ? "—" : inr(avgBill)}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-amber-100 bg-amber-50/70 p-5 dark:border-amber-900/40 dark:bg-amber-950/20">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-amber-100 dark:bg-amber-900/40">
              <Package
                size={18}
                className="text-amber-600 dark:text-amber-400"
              />
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-amber-600 dark:text-amber-400">
                Units Dispensed
              </p>
              <p className="text-2xl font-bold text-amber-950 dark:text-amber-100">
                {loading ? "—" : totalUnitsDispensed}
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

      {/* Charts Section */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Prescription Volume & Revenue Trend */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="mb-4 text-sm font-semibold text-slate-800 dark:text-slate-200">
            Prescription Revenue Over Time
          </p>
          {trendData.length === 0 ? (
            <div className="flex h-52 items-center justify-center text-xs text-slate-400">
              No trend data available.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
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
                />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Top 5 Medicines Dispensed */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="mb-4 text-sm font-semibold text-slate-800 dark:text-slate-200">
            Top Prescribed Medicines by Units
          </p>
          {top5Medicines.length === 0 ? (
            <div className="flex h-52 items-center justify-center text-xs text-slate-400">
              No medicines data available.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={top5Medicines} barSize={24}>
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: 12,
                    fontSize: 12,
                    border: "1px solid #e2e8f0",
                  }}
                  formatter={(v) => [v, "Units"]}
                  labelFormatter={(_, payload) =>
                    payload[0]?.payload?.fullName || ""
                  }
                />
                <Bar dataKey="quantity" fill="#10b981" radius={[4, 4, 0, 0]}>
                  {top5Medicines.map((_, i) => (
                    <Cell key={i} fill={i === 0 ? "#10b981" : "#3b82f6"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Medicines Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <div>
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              Prescribed Medicines Breakdown ({allMedicines.length})
            </p>
            <p className="text-xs text-slate-400">
              Detailed breakdown of medicines and quantities prescribed by {doctorName}
            </p>
          </div>
          <div className="relative">
            <Search
              size={14}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="search"
              placeholder="Filter medicine…"
              value={medicineSearch}
              onChange={(e) => setMedicineSearch(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 py-1 pl-8 pr-3 text-xs focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
        </div>

        {filteredMedicines.length === 0 ? (
          <div className="flex h-32 items-center justify-center text-xs text-slate-400">
            No matching medicines found.
          </div>
        ) : (
          <div className="max-h-80 overflow-y-auto">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800">
                <tr className="border-b border-slate-100 text-left font-medium text-slate-500 dark:border-slate-700">
                  <th className="px-5 py-2.5">Medicine Name</th>
                  <th className="px-4 py-2.5 text-right">Units Dispensed</th>
                  <th className="px-4 py-2.5 text-right">Revenue Generated</th>
                  <th className="px-4 py-2.5 text-right">% of Volume</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {medicinePagination.pageItems.map((m) => {
                  const share =
                    totalUnitsDispensed > 0
                      ? Math.round((m.quantity / totalUnitsDispensed) * 100)
                      : 0;
                  return (
                    <tr
                      key={m.name}
                      className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-5 py-2.5 font-medium text-slate-800 dark:text-slate-200">
                        <span className="flex items-center gap-1.5">
                          <Pill size={12} className="text-blue-500 shrink-0" />
                          {m.name}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold text-slate-700 dark:text-slate-300">
                        {m.quantity}
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold text-slate-900 dark:text-slate-100">
                        {inr(m.revenue)}
                      </td>
                      <td className="px-4 py-2.5 text-right text-slate-500">
                        {share}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {filteredMedicines.length > 0 && medicinePagination.pagination}
      </div>

      {/* Patient Invoices Log */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            Patient Prescriptions Log ({filteredInvoices.length})
          </p>
        </div>

        {filteredInvoices.length === 0 ? (
          <div className="flex h-36 items-center justify-center text-xs text-slate-400">
            No prescription invoices found in this date range.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-left font-medium uppercase text-slate-400 dark:border-slate-800">
                  <th className="px-5 py-3">Invoice No</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Branch</th>
                  <th className="px-5 py-3">Prescribed Items</th>
                  <th className="px-4 py-3 text-right">Bill Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {invoicePagination.pageItems.map((inv) => (
                  <tr
                    key={inv.id}
                    className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-5 py-3 font-mono font-medium text-blue-600 dark:text-blue-400">
                      {inv.invoice_no}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-800 dark:text-slate-200">
                      {inv.customer_name || (
                        <span className="italic text-slate-400">Walk-in</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {new Date(inv.created_at).toLocaleDateString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {inv.store_name}
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex flex-wrap gap-1">
                        {inv.items.map((item, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                          >
                            {item.product_name} ×{item.quantity}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums text-slate-900 dark:text-slate-100">
                      {inr(inv.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {filteredInvoices.length > 0 && invoicePagination.pagination}
      </div>
    </div>
  );
}
