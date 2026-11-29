"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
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
  Ban,
  TrendingDown,
  IndianRupee,
  FileX2,
  User,
  Calendar,
  Filter,
  RefreshCw,
  Lock,
} from "lucide-react";
import { Branch, inr, Profile } from "@/components/shared";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import { useRecordsPagination } from "@/components/records-pagination";

type CancelledInvoice = {
  id: string;
  invoice_no: string;
  customer_name: string | null;
  total: number;
  cancel_reason: string | null;
  cancelled_at: string | null;
  cancelled_by: string | null;
  store_id: string | null;
  store_name: string | null;
};

type UserProfile = { id: string; display_name: string | null };

function formatDate(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDay(iso: string) {
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
  });
}

function reasonColor(index: number) {
  const colors = [
    "#3b82f6",
    "#f59e0b",
    "#10b981",
    "#ef4444",
    "#8b5cf6",
    "#ec4899",
    "#14b8a6",
  ];
  return colors[index % colors.length];
}

export function CancellationsPanel({
  profile,
  isAdmin,
  branches,
  allBranches,
}: {
  profile: Profile | null;
  isAdmin: boolean;
  branches: Branch[];
  allBranches: boolean;
}) {
  const client = useMemo(() => createSupabaseBrowserClient(), []);
  const [records, setRecords] = useState<CancelledInvoice[]>([]);
  const [userMap, setUserMap] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [reasonSearch, setReasonSearch] = useState("");
  const [branchFilter, setBranchFilter] = useState("");

  const fetchData = useCallback(() => {
    if (!client || !profile) return;
    setLoading(true);

    async function run() {
      let query = client!
        .from("invoices")
        .select(
          "id, invoice_no, customer_name, total, cancel_reason, cancelled_at, cancelled_by, store_id, stores(name)",
        )
        .eq("status", "cancelled")
        .order("cancelled_at", { ascending: false });

      if (!isAdmin) {
        const storeIds = branches.map((b) => b.id);
        if (!allBranches && profile!.active_store_id) {
          query = query.eq("store_id", profile!.active_store_id);
        } else if (storeIds.length > 0) {
          query = query.in("store_id", storeIds);
        }
      }

      const { data, error } = await query;
      if (error) {
        console.error("Failed to fetch cancellations:", error.message);
        setLoading(false);
        return;
      }

      type RawInvoice = {
        id: string;
        invoice_no: string;
        customer_name: string | null;
        total: number;
        cancel_reason: string | null;
        cancelled_at: string | null;
        cancelled_by: string | null;
        store_id: string | null;
        stores: { name: string } | { name: string }[] | null;
      };

      const rows: CancelledInvoice[] = (
        (data ?? []) as unknown as RawInvoice[]
      ).map((row) => {
        const storeObj = Array.isArray(row.stores) ? row.stores[0] : row.stores;
        return {
          id: row.id,
          invoice_no: row.invoice_no,
          customer_name: row.customer_name,
          total: row.total,
          cancel_reason: row.cancel_reason,
          cancelled_at: row.cancelled_at,
          cancelled_by: row.cancelled_by,
          store_id: row.store_id,
          store_name:
            storeObj?.name ||
            branches.find((b) => b.id === row.store_id)?.name ||
            null,
        };
      });
      setRecords(rows);

      // Batch-fetch display names for cancelled_by UUIDs
      const uuids = [
        ...new Set(rows.map((r) => r.cancelled_by).filter(Boolean)),
      ] as string[];
      if (uuids.length > 0) {
        const { data: profileData } = await client!
          .from("profiles")
          .select("id, display_name")
          .in("id", uuids);
        const map: Record<string, string> = {};
        for (const p of (profileData ?? []) as UserProfile[]) {
          map[p.id] = p.display_name ?? p.id.slice(0, 8) + "…";
        }
        setUserMap(map);
      }

      setLoading(false);
    }

    void run();
  }, [client, profile, isAdmin, branches, allBranches]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // --- Filtering ---
  const filtered = records.filter((r) => {
    const day = (r.cancelled_at ?? "").slice(0, 10);
    const reason = (r.cancel_reason ?? "").toLowerCase();
    return (
      (!fromDate || day >= fromDate) &&
      (!toDate || day <= toDate) &&
      (!reasonSearch || reason.includes(reasonSearch.toLowerCase())) &&
      (!branchFilter || r.store_id === branchFilter)
    );
  });
  const { pageItems: pagedRecords, pagination } = useRecordsPagination(filtered);

  // Role guard — billing staff cannot see this page.
  if (profile && profile.role === "billing") {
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
            Cancellation records are only available to owners and admins.
          </p>
        </div>
      </div>
    );
  }

  // --- Stats ---
  const totalCount = filtered.length;
  const totalValue = filtered.reduce((s, r) => s + (r.total ?? 0), 0);

  // --- Reason breakdown ---
  const reasonMap: Record<string, number> = {};
  for (const r of filtered) {
    const key = r.cancel_reason?.trim() || "No reason given";
    reasonMap[key] = (reasonMap[key] ?? 0) + 1;
  }
  const reasonData = Object.entries(reasonMap)
    .sort((a, b) => b[1] - a[1])
    .map(([reason, count]) => ({ reason, count }));
  const topReason = reasonData[0]?.reason ?? "—";

  // --- Time series (group by day) ---
  const dayMap: Record<string, number> = {};
  for (const r of filtered) {
    if (!r.cancelled_at) continue;
    const day = r.cancelled_at.slice(0, 10);
    dayMap[day] = (dayMap[day] ?? 0) + 1;
  }
  const timeData = Object.entries(dayMap)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, count]) => ({ date, count, label: formatDay(date) }));

  const showBranchCol = isAdmin || (branches.length > 1 && allBranches);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <FileX2 size={24} className="text-rose-500" />
            Invoice Cancellations
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Track cancelled invoices, reasons, and trends over time.
          </p>
        </div>
        <button
          onClick={() => void fetchData()}
          disabled={loading}
          className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-600 shadow-sm transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
        >
          <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>

      {/* Stats cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-rose-100 bg-rose-50 p-5 dark:border-rose-900/40 dark:bg-rose-950/20">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-rose-100 dark:bg-rose-900/40">
              <Ban size={18} className="text-rose-600 dark:text-rose-400" />
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-rose-600 dark:text-rose-400">
                Total Cancellations
              </p>
              <p className="text-2xl font-bold text-rose-700 dark:text-rose-300">
                {loading ? "—" : totalCount}
              </p>
            </div>
          </div>
        </div>
        <div className="rounded-2xl border border-amber-100 bg-amber-50 p-5 dark:border-amber-900/40 dark:bg-amber-950/20">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-amber-100 dark:bg-amber-900/40">
              <IndianRupee
                size={18}
                className="text-amber-600 dark:text-amber-400"
              />
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-amber-600 dark:text-amber-400">
                Total Value Cancelled
              </p>
              <p className="text-2xl font-bold text-amber-700 dark:text-amber-300">
                {loading ? "—" : inr(totalValue)}
              </p>
            </div>
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-700 dark:bg-slate-900">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-slate-200 dark:bg-slate-800">
              <TrendingDown
                size={18}
                className="text-slate-600 dark:text-slate-400"
              />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Top Reason
              </p>
              <p
                className="mt-0.5 truncate text-sm font-semibold text-slate-700 dark:text-slate-200"
                title={topReason}
              >
                {loading ? "—" : topReason}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-100  p-4 dark:border-slate-700 dark:bg-slate-900">
        <Filter size={15} className="shrink-0 text-slate-400" />
        <input
          type="date"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          aria-label="From date"
        />
        <span className="text-xs text-slate-400">to</span>
        <input
          type="date"
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          aria-label="To date"
        />
        <input
          type="search"
          placeholder="Search reason…"
          value={reasonSearch}
          onChange={(e) => setReasonSearch(e.target.value)}
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          aria-label="Filter by reason"
        />
        {(isAdmin || branches.length > 1) && (
          <select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 w-30 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            aria-label="Filter by branch"
          >
            <option value="">All branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        )}
        {(fromDate || toDate || reasonSearch || branchFilter) && (
          <button
            onClick={() => {
              setFromDate("");
              setToDate("");
              setReasonSearch("");
              setBranchFilter("");
            }}
            className="ml-auto rounded-lg px-3 py-1.5 text-xs text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Clear filters
          </button>
        )}
      </div>

      {/* Charts row */}
      {!loading && timeData.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-2">
          {/* Time series */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
            <p className="mb-4 text-sm font-semibold text-slate-700 dark:text-slate-200">
              Cancellations Over Time
            </p>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={timeData} barSize={20}>
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: "#94a3b8" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: "#94a3b8" }}
                  axisLine={false}
                  tickLine={false}
                  width={28}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: 10,
                    fontSize: 12,
                    border: "1px solid #e2e8f0",
                  }}
                  formatter={(v) => [v, "Cancellations"]}
                  labelFormatter={(l) => `Date: ${l}`}
                />
                <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                  {timeData.map((_, i) => (
                    <Cell key={i} fill="#f43f5e" fillOpacity={0.8} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Reason breakdown */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
            <p className="mb-4 text-sm font-semibold text-slate-700 dark:text-slate-200">
              Cancellation Reasons
            </p>
            {reasonData.length === 0 ? (
              <p className="text-sm text-slate-400">No data.</p>
            ) : (
              <div className="space-y-3">
                {reasonData.slice(0, 7).map(({ reason, count }, i) => {
                  const pct =
                    totalCount > 0 ? Math.round((count / totalCount) * 100) : 0;
                  return (
                    <div key={reason}>
                      <div className="mb-1 flex items-center justify-between text-xs">
                        <span
                          className="max-w-[75%] truncate font-medium text-slate-700 dark:text-slate-300"
                          title={reason}
                        >
                          {reason}
                        </span>
                        <span className="text-slate-400">
                          {count} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: reasonColor(i),
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
        <div className="border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            Cancelled Invoices
            {!loading && (
              <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-normal text-slate-500 dark:bg-slate-800">
                {filtered.length}
              </span>
            )}
          </p>
        </div>

        {loading ? (
          <div className="flex h-40 items-center justify-center text-sm text-slate-400">
            Loading cancellations…
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex h-40 flex-col items-center justify-center gap-2 text-sm text-slate-400">
            <FileX2 size={32} className="opacity-30" />
            <p>No cancelled invoices found.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs font-medium uppercase tracking-wide text-slate-400 dark:border-slate-800">
                  <th className="px-4 py-3">Invoice</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">
                    <span className="flex items-center gap-1">
                      <Calendar size={12} />
                      Cancelled At
                    </span>
                  </th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3">
                    <span className="flex items-center gap-1">
                      <User size={12} />
                      Cancelled By
                    </span>
                  </th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  {showBranchCol && <th className="px-4 py-3">Branch</th>}
                </tr>
              </thead>
              <tbody>
                {pagedRecords.map((row) => (
                  <tr
                    key={row.id}
                    className="border-b border-slate-50 transition-colors last:border-0 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50"
                  >
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {row.invoice_no}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                      {row.customer_name ?? (
                        <span className="italic text-slate-400">Walk-in</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {formatDate(row.cancelled_at)}
                    </td>
                    <td className="px-4 py-3">
                      {row.cancel_reason ? (
                        <span
                          className="inline-block max-w-[180px] truncate rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-600 dark:bg-rose-950/40 dark:text-rose-400"
                          title={row.cancel_reason}
                        >
                          {row.cancel_reason}
                        </span>
                      ) : (
                        <span className="text-xs italic text-slate-400">
                          No reason
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {row.cancelled_by
                        ? (userMap[row.cancelled_by] ??
                          row.cancelled_by.slice(0, 8) + "…")
                        : "—"}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                      {inr(row.total)}
                    </td>
                    {showBranchCol && (
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {row.store_name ?? "—"}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {filtered.length > 0 && pagination}
      </div>
    </div>
  );
}
