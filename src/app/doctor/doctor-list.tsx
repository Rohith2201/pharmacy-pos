"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";
import {
  Stethoscope,
  TrendingUp,
  Receipt,
  IndianRupee,
  Calendar,
  Filter,
  RefreshCw,
  Search,
  ArrowRight,
  Pill,
  Lock,
  Building2,
} from "lucide-react";
import { Branch, inr, Profile } from "@/components/shared";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import { doctorToSlug, normalizeDoctorName } from "./doctor-utils";

type RawItem = {
  id?: string;
  product_name: string;
  quantity: number;
  price: number;
  line_total: number;
};

type RawInvoice = {
  id: string;
  invoice_no: string;
  customer_name: string | null;
  prescribed_by: string | null;
  total: number;
  created_at: string;
  store_id: string;
  stores: { name: string } | { name: string }[] | null;
  invoice_items?: RawItem[];
};

export type DoctorStats = {
  name: string;
  slug: string;
  totalPrescriptions: number;
  totalRevenue: number;
  avgBillValue: number;
  topMedicines: { name: string; quantity: number; revenue: number }[];
};

export function DoctorListPanel({
  profile,
  branches,
  allBranches,
}: {
  profile: Profile | null;
  branches: Branch[];
  allBranches: boolean;
}) {
  const client = useMemo(() => createSupabaseBrowserClient(), []);
  const isAdmin = profile?.role === "admin";
  const [loading, setLoading] = useState(true);
  const [invoices, setInvoices] = useState<RawInvoice[]>([]);
  const [search, setSearch] = useState("");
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
        console.error("Failed to fetch prescriber data:", error.message);
        setInvoices([]);
      } else {
        setInvoices((data ?? []) as unknown as RawInvoice[]);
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

  // Role guard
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

  // Filter invoices by branch
  const filteredInvoices = invoices.filter((inv) => {
    if (branchFilter && inv.store_id !== branchFilter) return false;
    if (!inv.prescribed_by || !inv.prescribed_by.trim()) return false;
    return true;
  });

  // Group by doctor
  const doctorMap = new Map<
    string,
    {
      name: string;
      slug: string;
      totalPrescriptions: number;
      totalRevenue: number;
      medicines: Map<string, { name: string; quantity: number; revenue: number }>;
    }
  >();

  for (const inv of filteredInvoices) {
    const rawDoc = inv.prescribed_by?.trim();
    if (!rawDoc) continue;
    const docName = normalizeDoctorName(rawDoc);
    const slug = doctorToSlug(docName);

    if (!doctorMap.has(slug)) {
      doctorMap.set(slug, {
        name: docName,
        slug,
        totalPrescriptions: 0,
        totalRevenue: 0,
        medicines: new Map(),
      });
    }

    const doc = doctorMap.get(slug)!;
    doc.totalPrescriptions += 1;
    doc.totalRevenue += inv.total || 0;

    for (const item of inv.invoice_items || []) {
      const mName = item.product_name.trim();
      if (!doc.medicines.has(mName)) {
        doc.medicines.set(mName, { name: mName, quantity: 0, revenue: 0 });
      }
      const m = doc.medicines.get(mName)!;
      m.quantity += item.quantity || 1;
      m.revenue += item.line_total || 0;
    }
  }

  // Convert to array
  const allDoctorStats: DoctorStats[] = Array.from(doctorMap.values()).map(
    (doc) => {
      const sortedMeds = Array.from(doc.medicines.values()).sort(
        (a, b) => b.quantity - a.quantity,
      );
      return {
        name: doc.name,
        slug: doc.slug,
        totalPrescriptions: doc.totalPrescriptions,
        totalRevenue: doc.totalRevenue,
        avgBillValue:
          doc.totalPrescriptions > 0
            ? Math.round(doc.totalRevenue / doc.totalPrescriptions)
            : 0,
        topMedicines: sortedMeds,
      };
    },
  );

  // Search & sort
  const visibleDoctors = allDoctorStats
    .filter((d) =>
      d.name.toLowerCase().includes(search.trim().toLowerCase()),
    )
    .sort((a, b) => b.totalRevenue - a.totalRevenue);

  // Totals
  const totalDoctorsCount = doctorMap.size;
  const totalPrescriptionsCount = filteredInvoices.length;
  const totalPrescriptionRevenue = filteredInvoices.reduce(
    (acc, inv) => acc + (inv.total || 0),
    0,
  );
  const overallAvgBill =
    totalPrescriptionsCount > 0
      ? Math.round(totalPrescriptionRevenue / totalPrescriptionsCount)
      : 0;

  // Chart top 5
  const chartData = visibleDoctors.slice(0, 5).map((d) => ({
    name: d.name.length > 15 ? d.name.slice(0, 15) + "…" : d.name,
    fullName: d.name,
    revenue: d.totalRevenue,
  }));
  const chartColors = ["#3b82f6", "#10b981", "#8b5cf6", "#f59e0b", "#ec4899"];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="grid h-10 w-10 place-items-center rounded-2xl bg-blue-100 text-blue-600 dark:bg-blue-950 dark:text-blue-400">
              <Stethoscope size={22} />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">
                Doctors & Prescribers
              </h1>
              <p className="text-sm text-slate-500">
                Track revenue, prescription volume, and top medicines prescribed by each doctor.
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
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-blue-100 bg-blue-50/70 p-5 dark:border-blue-900/40 dark:bg-blue-950/20">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-blue-100 dark:bg-blue-900/40">
              <Stethoscope size={18} className="text-blue-600 dark:text-blue-400" />
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-blue-600 dark:text-blue-400">
                Total Doctors
              </p>
              <p className="text-2xl font-bold text-blue-950 dark:text-blue-100">
                {loading ? "—" : totalDoctorsCount}
              </p>
            </div>
          </div>
        </div>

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
                Prescription Revenue
              </p>
              <p className="text-2xl font-bold text-emerald-950 dark:text-emerald-100">
                {loading ? "—" : inr(totalPrescriptionRevenue)}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-violet-100 bg-violet-50/70 p-5 dark:border-violet-900/40 dark:bg-violet-950/20">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-violet-100 dark:bg-violet-900/40">
              <Receipt
                size={18}
                className="text-violet-600 dark:text-violet-400"
              />
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-violet-600 dark:text-violet-400">
                Prescription Bills
              </p>
              <p className="text-2xl font-bold text-violet-950 dark:text-violet-100">
                {loading ? "—" : totalPrescriptionsCount}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-amber-100 bg-amber-50/70 p-5 dark:border-amber-900/40 dark:bg-amber-950/20">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-amber-100 dark:bg-amber-900/40">
              <TrendingUp
                size={18}
                className="text-amber-600 dark:text-amber-400"
              />
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-amber-600 dark:text-amber-400">
                Avg Bill Value
              </p>
              <p className="text-2xl font-bold text-amber-950 dark:text-amber-100">
                {loading ? "—" : inr(overallAvgBill)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <Filter size={16} className="text-slate-400" />
        <div className="relative min-w-[200px] flex-1 sm:flex-initial">
          <Search
            size={15}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            type="search"
            placeholder="Search doctor or clinic…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-sm focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
          />
        </div>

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

      {/* Top 5 Revenue Chart */}
      {!loading && chartData.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="mb-4 text-sm font-semibold text-slate-800 dark:text-slate-200">
            Top Prescribing Doctors by Revenue (₹)
          </p>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={chartData} barSize={28}>
              <XAxis
                dataKey="name"
                tick={{ fontSize: 12, fill: "#64748b" }}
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
                labelFormatter={(_, payload) =>
                  payload[0]?.payload?.fullName || ""
                }
              />
              <Bar dataKey="revenue" radius={[6, 6, 0, 0]}>
                {chartData.map((_, i) => (
                  <Cell
                    key={i}
                    fill={chartColors[i % chartColors.length]}
                    fillOpacity={0.85}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Main Doctors Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            All Doctors ({visibleDoctors.length})
          </p>
        </div>

        {loading ? (
          <div className="flex h-40 items-center justify-center text-sm text-slate-400">
            Loading doctors directory…
          </div>
        ) : visibleDoctors.length === 0 ? (
          <div className="flex h-44 flex-col items-center justify-center gap-2 text-sm text-slate-400">
            <Stethoscope size={36} className="opacity-30 text-blue-500" />
            <p>No doctor prescriptions found in this period.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs font-medium uppercase tracking-wider text-slate-400 dark:border-slate-800">
                  <th className="px-5 py-3">Doctor / Clinic</th>
                  <th className="px-4 py-3 text-center">Bills</th>
                  <th className="px-4 py-3 text-right">Revenue Generated</th>
                  <th className="px-4 py-3 text-right">Avg Bill</th>
                  <th className="px-5 py-3">Top Prescribed Medicines</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {visibleDoctors.map((doc, idx) => (
                  <tr
                    key={doc.slug}
                    className="group transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <span className="grid h-7 w-7 place-items-center rounded-lg bg-blue-50 text-xs font-bold text-blue-600 dark:bg-blue-950 dark:text-blue-300">
                          #{idx + 1}
                        </span>
                        <div>
                          <Link
                            href={`/doctor/${doc.slug}`}
                            className="font-semibold text-slate-900 hover:text-blue-600 dark:text-slate-100 dark:hover:text-blue-400"
                          >
                            {doc.name}
                          </Link>
                          <p className="text-xs text-slate-400">
                            {doc.totalPrescriptions} orders
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-4 text-center font-medium text-slate-600 dark:text-slate-300">
                      {doc.totalPrescriptions}
                    </td>
                    <td className="px-4 py-4 text-right font-bold tabular-nums text-slate-900 dark:text-slate-100">
                      {inr(doc.totalRevenue)}
                    </td>
                    <td className="px-4 py-4 text-right tabular-nums text-slate-600 dark:text-slate-400">
                      {inr(doc.avgBillValue)}
                    </td>
                    <td className="px-5 py-4">
                      {doc.topMedicines.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {doc.topMedicines.slice(0, 3).map((med) => (
                            <span
                              key={med.name}
                              className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                              title={`${med.name} (${med.quantity} units)`}
                            >
                              <Pill size={11} className="text-blue-500" />
                              <span className="max-w-[120px] truncate">
                                {med.name}
                              </span>
                              <span className="text-[10px] text-slate-400 font-semibold">
                                ×{med.quantity}
                              </span>
                            </span>
                          ))}
                          {doc.topMedicines.length > 3 && (
                            <span className="text-xs text-slate-400">
                              +{doc.topMedicines.length - 3} more
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400 italic">
                          No items tracked
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-4 text-right">
                      <Link
                        href={`/doctor/${doc.slug}`}
                        className="inline-flex items-center gap-1 rounded-xl bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-600 transition hover:bg-blue-600 hover:text-white dark:bg-blue-950 dark:text-blue-300 dark:hover:bg-blue-600 dark:hover:text-white"
                      >
                        Doctor Profile
                        <ArrowRight size={13} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
